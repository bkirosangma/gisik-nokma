import { z } from 'zod';
import type { Session } from '../session.js';
import { readFlow, toFlowAnswer } from './flow-answer.js';
import { hasEffects, planTickets, previewSentence, toDecidePlan } from './decision.js';
import { DECIDE_PATH, decideDoorPlanSchema, decideFiledSchema, isDraftDetail, parseWire, postDecide } from './flow-seams.js';
import { confirmOrPreview } from './preview.js';
import { MAX_PUBLISH_SET, publishAll, publishOrder, publishPreview, tooManyDraftsSentence } from './publish-order.js';
import { readOrNotFound } from './reads.js';
import { isIsoDay, readTimeline, windowError } from './timeline-window.js';
import type { ToolDefinition } from './read-tools.js';
import { envelopeFor, submitOne } from './submit.js';

const id = z.string().min(1);
const dayArg = z.string().refine(isIsoDay, 'a real day as YYYY-MM-DD');
const timelineShape = {
  workspaceId: id.optional(), workspaceIds: z.array(id).min(1).max(20).optional(), projectIds: z.array(id).max(50).optional(),
  mine: z.boolean().optional(), from: dayArg.optional(), to: dayArg.optional(), includeTray: z.boolean().optional(),
  limit: z.number().int().min(1).max(500).optional(), cursor: z.string().regex(/^\d+$/).optional(),
};
const waitShape = { workspaceId: id, ticketId: id, value: z.boolean() };

const TICKET_PATH = (workspaceId: string, ticketId: string): string => `/v1/workspaces/${encodeURIComponent(workspaceId)}/tickets/${encodeURIComponent(ticketId)}`;
const decisionTicketSchema = z.object({
  key: z.string().nullable(),
  ticketState: z.object({
    draft: z.unknown().optional(), // Drafts T4 G7: present on a draft (isDraftDetail)
    stateId: z.string(), stateCategory: z.string(), workflowId: z.string(),
    outcome: z.string().nullable().optional(), // Part 2: absent when there is none
  }),
});
type DecisionTicket = z.infer<typeof decisionTicketSchema>;
const readDecision = async (session: Session, workspaceId: string, ticketId: string): Promise<DecisionTicket> =>
  parseWire(decisionTicketSchema, await readOrNotFound(session, TICKET_PATH(workspaceId, ticketId), 'ticket'), 'ticket');

const WORKFLOW_PATH = (workspaceId: string, workflowId: string): string => `/v1/workspaces/${encodeURIComponent(workspaceId)}/workflows/${encodeURIComponent(workflowId)}`;
const workflowReadSchema = z.object({ workflow: z.object({
  states: z.array(z.object({ id: z.string(), name: z.string(), category: z.string() })),
  transitions: z.array(z.object({ from: z.string(), to: z.string() })),
}) });
type Candidate = { id: string; name: string };
/** Spec §14 :795 (planner ruling 2026-10-04): the terminal states reachable from the Decision's current state by ONE declared edge (`from` the state or `*`), in declared order. */
async function terminalCandidates(session: Session, workspaceId: string, ticket: DecisionTicket): Promise<Candidate[]> {
  const { workflow } = parseWire(workflowReadSchema, await readOrNotFound(session, WORKFLOW_PATH(workspaceId, ticket.ticketState.workflowId), 'workflow'), 'workflow');
  const here = ticket.ticketState.stateId;
  return workflow.states
    .filter((st) => st.category === 'terminal' && workflow.transitions.some((t) => (t.from === here || t.from === '*') && t.to === st.id))
    .map(({ id, name }) => ({ id, name }));
}

/** What happened to the Decision itself, from the request, the door's own `filed` list (no re-read) and the candidates read before the request. */
function finishAnswer(ticket: DecisionTicket, ask: { outcome: string | null; close: boolean }, filed: readonly string[], candidates: readonly Candidate[]): Record<string, unknown> {
  if (ask.outcome === null) return { closed: false, why: 'outcome-cleared' };
  if (ticket.ticketState.stateCategory === 'terminal') return { closed: false, why: 'already-finished' };
  if (!ask.close) return { closed: false, why: 'close-not-requested' };
  if (filed.includes('ticket.transitioned')) return { closed: true };
  return { closed: false, why: candidates.length > 1 ? 'several-terminal-states' : 'no-terminal-state-reachable', candidates: candidates.map(({ id, name }) => ({ id, name })) };
}

/**
 * The Workflow / Timeline graph tools (Graph Part 5). One module, five tools, appended one per task:
 * set_wait_for_all (T1), get_flow (T2), get_timeline (T3), resolve_decision (T4), publish_flow (T5).
 * Every write is a visible, attributed (`origin: 'mcp'`) and removable act (rule D2).
 */
export function flowTools(session: Session): ToolDefinition[] {
  return [
    {
      name: 'set_wait_for_all',
      description:
        'Turn "wait for all incoming" on or off for a ticket in a flow. Off (the default): the ticket moves from Backlog to its first status as soon as ANY ticket that leads to it ' +
        'is done. On: it waits until ALL of them are done (a branch a Decision did not take does not count). Turn it off again with value false. update_ticket cannot set it.',
      inputSchema: waitShape,
      handler: async (args) => {
        const a = z.object(waitShape).parse(args);
        // Off clears the field (`null`), never `false`: the domain takes `true` or a clear (`waitForAllValueSchema`, Part 2 T4).
        const event = envelopeFor(session, a.workspaceId, { kind: 'ticket', id: a.ticketId }, 'ticket.field_set', { fieldId: 'waitForAll', value: a.value ? true : null });
        return { result: await submitOne(session, event) };
      },
    },
    {
      name: 'get_flow',
      description:
        'Read the flow a ticket belongs to: the tickets connected to it by "leads to" arrows, in flow order, with the arrows. Per ticket: status, wait-for-all, estimate and rework estimate, round (how many times the flow reran it), ' +
        'a Decision\'s current outcome and every pass (with its revisions), a "Not taken" resolution, the alternate branches of a Decision it sits behind, its work periods (real time worked, one per pass), ' +
        'planned intervals (pruned ones are branches the Decision left), its actual start and end, the reason it is not on the timeline, and the notes attached to it. Arrows carry `loop` and, for a loop, `taken`: ' +
        'how many passes took it. `autoMoves` lists what the flow did by itself (moved to To do, reopened, closed Not taken). Only what you can see; your own drafts are included, other people\'s never are.',
      inputSchema: { workspaceId: id, ticketId: id },
      handler: async (args) => {
        const a = z.object({ workspaceId: id, ticketId: id }).parse(args);
        return toFlowAnswer(await readFlow(session, a.workspaceId, a.ticketId));
      },
    },
    {
      name: 'get_timeline',
      description:
        'Read the timeline: who works on what, and when. Give workspaceId (one workspace) OR workspaceIds (several), optionally projectIds, and mine: true for only your own work (default: everything you can see). ' +
        'Window: from / to as YYYY-MM-DD, default 14 days back to 60 days ahead, at most 180 days; call again with the next window for more. Each item has its `segments` (real work periods, including those of a Not-taken ticket that was worked, planned intervals, the ghosts of branches a Decision left, and a one-day stub for a Not-taken ticket that never started), ' +
        '`basis` (explicit dates or chained from a predecessor), `state`, `pin` (how many notes and attachments it has), and a "Not taken" `resolution`. `flows` lists which items are connected. Items are ordered by start, then key; ' +
        'limit (default 200, at most 500) and cursor page them. includeTray: true also lists up to 200 tickets with no dates or estimate ("not on the timeline yet") with the reason; `trayCount` always says how many there are. Your own drafts are included, other people\'s never are.',
      inputSchema: timelineShape,
      handler: async (args) => {
        const a = z.object(timelineShape).parse(args);
        if (a.workspaceId === undefined && a.workspaceIds === undefined) throw new Error('get_timeline needs a scope: pass workspaceId (one workspace) or workspaceIds (several).');
        if (a.workspaceId !== undefined && a.workspaceIds !== undefined) throw new Error('get_timeline takes workspaceId OR workspaceIds, not both.');
        if (a.from !== undefined && a.to !== undefined) {
          const bad = windowError(a.from, a.to);
          if (bad !== null) throw new Error(bad);
        }
        return readTimeline(session, { workspaceIds: a.workspaceIds ?? [a.workspaceId!], projectIds: a.projectIds ?? [], mine: a.mine ?? false }, {
          from: a.from, to: a.to, includeTray: a.includeTray ?? false, limit: a.limit ?? 200, cursor: a.cursor,
        });
      },
    },
    {
      name: 'resolve_decision',
      description:
        'Record which way a Decision goes. outcome is one of the labels on the arrows leaving it, or null to clear the choice. A first choice is a new pass; a different choice later is a REVISION of the current pass ' +
        '(it is recorded as one); clearing returns the steps the Decision had marked "Not taken" to Backlog. By default (close: true) the Decision is also finished in the same step when exactly ONE finished status can be reached from where it is; with none or several it records the outcome only and finish.candidates lists them; ' +
        'close: false records the outcome only. When the Decision is not finished, `finish.why` says why; use transition_ticket to finish it. Choosing can move OTHER tickets: reopen a loop, send its steps back to Backlog, close the branch not taken. ' +
        'When it would, confirm_name must be the Decision\'s KEY (e.g. GN-145); without it you get a preview of exactly what would move and nothing changes. closeStarted lists started steps on the branch being left to close as "Not taken" ' +
        '(default: they keep going; the preview lists them). The moves are made by the flow a moment after this call and show in get_flow. Revise it, or clear it with outcome null, to undo.',
      inputSchema: { workspaceId: id, ticketId: id, outcome: z.string().min(1).nullable(), close: z.boolean().optional(), closeStarted: z.array(id).max(50).optional(), confirm_name: z.string().optional() },
      handler: async (args) => {
        const a = z.object({ workspaceId: id, ticketId: id, outcome: z.string().min(1).nullable(), close: z.boolean().optional(), closeStarted: z.array(id).max(50).optional(), confirm_name: z.string().optional() }).parse(args);
        const ticket = await readDecision(session, a.workspaceId, a.ticketId);
        if (isDraftDetail(ticket)) throw new Error('a draft cannot be decided: publish it first (publish_draft, or publish_flow for the whole flow).');
        const from = ticket.ticketState.outcome ?? null;
        const close = a.close ?? true;
        const door = DECIDE_PATH(a.workspaceId, a.ticketId);
        // Spec §14 :795 `close` (ruling P1; (planner ruling 2026-10-04)): with close and an outcome, an unfinished Decision finishes only when EXACTLY ONE
        // terminal state is reachable from its current state by one declared edge; that id rides both requests. None or several: null (record
        // the outcome only) and the candidates in the answer. close: false sends null. A clear or a finished Decision omits it, as before.
        const finishing = close && a.outcome !== null && ticket.ticketState.stateCategory !== 'terminal';
        const candidates = finishing ? await terminalCandidates(session, a.workspaceId, ticket) : [];
        const finishStateId = finishing && candidates.length === 1 ? candidates[0]!.id : null;
        const body = { outcome: a.outcome, from, closeStarted: a.closeStarted ?? [], ...(finishing || !close ? { finishStateId } : {}) };
        // The server's own plan, with the steps the caller cannot see counted: nothing is written by this request.
        const dry = parseWire(decideDoorPlanSchema, await postDecide(session, door, { ...body, dryRun: true }), 'decide plan').plan;
        // The engine's own sentence, verbatim (ruling P3): nothing has been written.
        if (dry.blocked !== null) throw new Error(`refused by decision.cascade-blocked: ${dry.blocked.sentence}`);
        const nodes = dry.moves.length + dry.started.length > 0 ? (await readFlow(session, a.workspaceId, a.ticketId)).nodes : [];
        const plan = toDecidePlan(dry, nodes);
        if (hasEffects(plan)) {
          const preview = await confirmOrPreview(ticket.key ?? a.ticketId, a.confirm_name, async () => ({
            sentence: previewSentence(plan, { outcome: a.outcome, revised: from !== null }),
            counts: { reopened: plan.reopened.length, backToBacklog: plan.backToBacklog.length, closedNotTaken: plan.closedNotTaken.length },
          }));
          if (preview !== null) return { ...preview, tickets: planTickets(plan), startedTickets: plan.startedTickets, hiddenMoves: plan.hiddenMoves };
        }
        const written = parseWire(decideFiledSchema, await postDecide(session, door, body), 'decide');
        // pass and revised are the door's own answer (ruling P2): no re-read.
        return { filed: written.filed, pass: written.pass, revised: written.revised, cascade: hasEffects(plan) ? 'pending' : 'none', finish: finishAnswer(ticket, { outcome: a.outcome, close }, written.filed, candidates) };
      },
    },
    {
      name: 'publish_flow',
      description:
        'Publish every draft in the flow a ticket belongs to, all or nothing, in flow order with a draft parent ahead of its children. Your drafts have no ticket key and are private until published; publishing gives each the next key of its project. ' +
        'Without confirm: true you get a preview (the drafts, their order) and nothing changes. If any draft is refused, none is published and the refusal names the draft; fix it and call again (drafts already published are skipped). ' +
        'At most 200 drafts are published at once and a publish is never split: a larger flow is refused, publish it in parts from the app. ' +
        'Publishing a flow cannot be undone: a published ticket cannot become a draft again, it can only be deleted like any other ticket. The flow may then move tickets by itself (a published step whose predecessors are done is promoted to To do).',
      inputSchema: { workspaceId: id, ticketId: id, confirm: z.boolean().optional() },
      handler: async (args) => {
        const a = z.object({ workspaceId: id, ticketId: id, confirm: z.boolean().optional() }).parse(args);
        const flow = await readFlow(session, a.workspaceId, a.ticketId);
        const drafts = publishOrder(flow.nodes.filter((n) => n.draft).map((n) => ({ id: n.id, title: n.title, parentId: n.parentId })));
        if (drafts.length === 0) return { published: [], nothingToPublish: true, message: 'There are no drafts in this flow, so nothing was published.' };
        // Before any request beyond the flow read, preview included: one atomic publish of at most 200 (ruling P4).
        if (drafts.length > MAX_PUBLISH_SET) throw new Error(tooManyDraftsSentence(drafts.length));
        return a.confirm === true ? publishAll(session, a.workspaceId, drafts) : publishPreview(drafts);
      },
    },
  ];
}
