import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { newUlid, planSettle, type SubmittedEvent, type WorkflowDef } from '@gisik-nokma/domain';
import type { Queryable } from '../db/queryable.js';
import { decideRefusal, finishQuestion, finishRefusal, NOTHING_MOVES, passAndRevision, previewOf, proposedNodes, type DecideBody } from '../flow/decide-preview.js';
import { readFlowView } from '../flow/flow-view.js';
import { readFlow } from '../flow/read-flow.js';
import { cascadeSentence } from '../gates/decision-gates.js';
import type { ClientIngest } from '../ingest/ingest-service.js';
import { getTicketStateFromDb } from '../projections/tickets.js';
import { ticketIsLive, ticketIsOpenable } from '../read/live-ticket.js';
import { READ_NOT_FOUND_BODY, requireMember } from '../read/membership.js';
import { foldedDefKey, foldedWorkflowDefs } from '../read/workflow-defs.js';
import { canSee } from '../visibility/can-see.js';
import { ticketAccess } from '../visibility/can-open.js';

const ULID_PATTERN = '^[0-9A-HJKMNP-TV-Z]{26}$';

/**
 * The seed's liveness, in the path's workspace. A visible ticket asks `ticketIsLive` (`LIVE_TICKET_WHERE`); the author's own
 * draft asks `ticketIsOpenable` (`LIVE_BASE_WHERE`: not deleted, its project not deleted), because `LIVE_TICKET_WHERE`
 * refuses every draft. Both are scoped to the PATH's workspace: `ticketAccess` reads the ticket's own workspace, so without
 * that clause a draft of workspace B would seed a read in workspace A.
 */
// planner ruling 2026-10-04: T3-Q1 (spec FL-1 :363 "plus the viewer's own drafts", D-8 :817)
async function seedIsLive(db: Queryable, workspaceId: string, ticketId: string, access: 'visible' | 'own-draft'): Promise<boolean> {
  if (access === 'visible') return ticketIsLive(db, workspaceId, ticketId);
  return ticketIsOpenable(db, workspaceId, ticketId);
}

/**
 * `GET /v1/workspaces/:workspaceId/tickets/:ticketId/flow` (FL-1, FL-2; Part 3 D-W3-4): one `FlowRead` for the signed-in
 * viewer, seeded from a ticket they can see or their own draft (`ticketAccess`, the detail route's door). A caller outside
 * the workspace, a seed they cannot open, one that does not exist and one that is deleted all answer the one shared 404
 * body, so the route is no oracle (planner ruling 2026-10-04: T3-Q4, the guard order need not be the attachments route's).
 */
export function registerFlowRoutes(app: FastifyInstance, deps: { pool: Queryable; ingest: ClientIngest }, requireSession: preHandlerHookHandler): void {
  app.get<{ Params: { workspaceId: string; ticketId: string } }>(
    '/v1/workspaces/:workspaceId/tickets/:ticketId/flow',
    { preHandler: requireSession },
    async (request, reply) => {
      const { workspaceId, ticketId } = request.params;
      const eff = await requireMember(deps.pool, request.currentUserId, workspaceId);
      if (eff === null) return reply.code(404).send(READ_NOT_FOUND_BODY);
      // planner ruling 2026-10-04: T3-Q1 — `ticketAccess` replaces `canSee`, so the author's own draft is a seed
      const access = await ticketAccess(deps.pool, request.currentUserId, ticketId);
      if (access === 'none') return reply.code(404).send(READ_NOT_FOUND_BODY);
      if (!(await seedIsLive(deps.pool, workspaceId, ticketId, access))) return reply.code(404).send(READ_NOT_FOUND_BODY);
      return readFlowView(deps.pool, { workspaceId, seedId: ticketId, viewerId: request.currentUserId, eff });
    },
  );

  /**
   * `POST /v1/workspaces/:ws/tickets/:id/decide`: choose (or clear) a Decision's outcome. `dryRun: true` answers the plan for THIS viewer and
   * writes nothing; otherwise the outcome and, when the Decision is not finished yet, the person's finishing transition are filed as ONE atomic
   * batch, as the caller, from the door the request came through (never from the body). Every guard that hides a ticket is the shared 404.
   * The dry run plans; only the write runs the server gates (`decision.bad-close-started`, `decision.cascade-blocked`). `finishStateId`
   * (D-W3-53): omitted = the first-declared terminal state, `null` = record the outcome only, a string = that terminal state. A write
   * answers `{filed, pass, revised}` read from the folded state after the commit (D-W3-54).
   */
  app.post<{ Params: { workspaceId: string; ticketId: string }; Body: DecideBody }>(
    '/v1/workspaces/:workspaceId/tickets/:ticketId/decide',
    {
      preHandler: requireSession,
      schema: {
        body: {
          type: 'object',
          required: ['outcome'],
          additionalProperties: false,
          properties: {
            outcome: { type: ['string', 'null'], maxLength: 60 },
            from: { type: ['string', 'null'], maxLength: 60 },
            closeStarted: { type: 'array', maxItems: 50, uniqueItems: true, items: { type: 'string', pattern: ULID_PATTERN } },
            dryRun: { type: 'boolean' },
            finishStateId: { type: ['string', 'null'], minLength: 1, maxLength: 64 },
          },
        },
      },
    },
    async (request, reply) => {
      const { workspaceId, ticketId } = request.params;
      const body = request.body;
      const eff = await requireMember(deps.pool, request.currentUserId, workspaceId);
      if (eff === null) return reply.code(404).send(READ_NOT_FOUND_BODY);
      if (!(await ticketIsLive(deps.pool, workspaceId, ticketId))) return reply.code(404).send(READ_NOT_FOUND_BODY);
      if (!(await canSee(deps.pool, request.currentUserId, ticketId))) return reply.code(404).send(READ_NOT_FOUND_BODY);

      // The whole flow, hidden tickets included: a hole between two visible tickets still changes the plan.
      const whole = await readFlow(deps.pool, { workspaceId, seedId: ticketId, viewerId: null });
      const node = whole.nodes.find((n) => n.id === ticketId);
      if (node === undefined) return reply.code(404).send(READ_NOT_FOUND_BODY);

      const refusal = decideRefusal(node, whole.edges, body);
      if (refusal !== null) return reply.code(refusal.status).send({ rule: refusal.rule, reason: refusal.reason });

      // D-W3-53. Only an unfinished Decision has anything to finish; on a finished one `finishStateId` is ignored (a revision files the outcome alone).
      const unfinished = node.category !== 'terminal';
      const recordOnly = unfinished && body.finishStateId === null;
      const asksFinish = unfinished && body.outcome !== null && body.finishStateId !== null && (typeof body.finishStateId === 'string' || body.dryRun === true);
      let def: WorkflowDef | undefined;
      if (asksFinish) {
        const state = await getTicketStateFromDb(deps.pool, workspaceId, ticketId);
        const defs = state === null ? new Map() : await foldedWorkflowDefs(deps.pool, workspaceId, [{ workflowId: state.workflowId, version: state.workflowVersion }]);
        def = state === null ? undefined : defs.get(foldedDefKey(state.workflowId, state.workflowVersion));
      }
      if (asksFinish && typeof body.finishStateId === 'string') {
        const bad = def === undefined
          ? { status: 422 as const, rule: 'decision.bad-finish-state', reason: "Choose a finished state of this decision's workflow." }
          : finishRefusal(def, node.stateId, body.finishStateId);
        if (bad !== null) return reply.code(bad.status).send({ rule: bad.rule, reason: bad.reason });
      }

      if (body.dryRun === true) {
        if (recordOnly) return { plan: NOTHING_MOVES };
        const plan = planSettle({
          nodes: proposedNodes(whole.nodes, ticketId, body.outcome),
          edges: whole.edges,
          decisionId: ticketId,
          closeStarted: body.closeStarted ?? [],
        });
        // What this viewer may be NAMED is what is on this viewer's own graph.
        const mine = await readFlow(deps.pool, { workspaceId, seedId: ticketId, viewerId: request.currentUserId });
        // The blocker's sentence is the write gate's own (D-W3-55), so the preview says what the 422 will say.
        const words = plan.blocked === null ? undefined : await cascadeSentence(deps.pool, workspaceId, request.currentUserId, plan.blocked);
        const preview = previewOf(plan, new Set(mine.nodes.map((n) => n.id)), words);
        // The default finishing move may be unreachable (e.g. no To do to Done edge): say which finished states are, instead of a dead end at the write.
        const finish = asksFinish && body.finishStateId === undefined && def !== undefined ? finishQuestion(def, node.stateId, node.firstTerminalStateId) : null;
        return { plan: finish === null ? preview : { ...preview, finish } };
      }

      const origin = request.authKind === 'mcp-token' ? 'mcp' : 'web';
      const claim = (type: string, payload: Record<string, unknown>): SubmittedEvent => ({
        id: newUlid(),
        workspaceId,
        entity: { kind: 'ticket', id: ticketId },
        type,
        version: 1,
        payload,
        actorId: request.currentUserId,
        origin,
        clientTime: new Date().toISOString(),
      });
      const events: SubmittedEvent[] = [
        claim('ticket.decided', {
          outcome: body.outcome,
          ...(body.from === undefined ? {} : { from: body.from }),
          ...(body.closeStarted === undefined || body.closeStarted.length === 0 ? {} : { closeStarted: body.closeStarted }),
        }),
      ];
      if (body.outcome !== null && unfinished && !recordOnly) {
        const finishTo = typeof body.finishStateId === 'string' ? body.finishStateId : node.firstTerminalStateId;
        if (finishTo === null) {
          return reply.code(422).send({ rule: 'decision.no-terminal-state', reason: 'This decision has no finished state to move to.' });
        }
        events.push(claim('ticket.transitioned', { to: finishTo }));
      }

      // `ingestClientAtomic` (the GATED door) is deliberate defence in depth. Today every role that can see a ticket may file
      // `ticket.decided` (check-permission.ts ~1893), so swapping in the ungated door would change no answer; the gate is what
      // will refuse a future read-only role, and it covers a race between this route's guards and the commit.
      const outcome = await deps.ingest.ingestClientAtomic(events, request.currentUserId);
      if (outcome.status === 'committed') {
        // PS-10 (D-W3-54): read back from the folded state, compared with the passes the node carried before the write.
        const after = (await getTicketStateFromDb(deps.pool, workspaceId, ticketId))?.passes ?? [];
        return { filed: events.map((e) => e.type), ...passAndRevision(node.passes, after) };
      }
      const failed = outcome.result;
      if (failed.status === 'refused') return reply.code(failed.rule === 'decision.stale-from' ? 409 : 422).send({ rule: failed.rule, reason: failed.reason });
      if (failed.status === 'invalid') return reply.code(400).send({ rule: `ingest.${failed.code}`, reason: failed.message });
      return reply.code(409).send({ rule: 'decision.not-filed', reason: 'The choice could not be filed. Nothing changed.' });
    },
  );
}
