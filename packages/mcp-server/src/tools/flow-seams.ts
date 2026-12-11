import { z } from 'zod';
import { stateCategorySchema } from '@gisik-nokma/domain';
import { HttpError } from '../http-client.js';
import type { Session } from '../session.js';

/**
 * THE SEAM FILE. Every route, wire shape and field name that Graph Parts 2 to 4 and the Drafts plan own is spelled
 * here and nowhere else in `packages/mcp-server`. A name that differs on the landed code is fixed in this file;
 * a piece that is MISSING is not built here (see the Part 5 plan's Global Constraints).
 */

/** Drafts T4 (G7): the server's ticket detail of the author's own draft carries `ticketState.draft = {authorId, at}` (probe S2). A published ticket has no such member. */
export function isDraftDetail(detail: { ticketState?: { draft?: unknown } }): boolean {
  return detail.ticketState?.draft !== undefined;
}

const enc = encodeURIComponent;

/** Graph Part 3: `GET /v1/workspaces/:ws/tickets/:id/flow` (spec §4, FL-1 to FL-3). Probe S4. */
export const FLOW_PATH = (workspaceId: string, ticketId: string): string => `/v1/workspaces/${enc(workspaceId)}/tickets/${enc(ticketId)}/flow`;

const at = z.string().min(1);
const passRecord = z.object({
  pass: z.number().int().min(1), outcome: z.string().nullable(), by: z.string(), at,
  revisions: z.array(z.object({ from: z.string().nullable(), to: z.string().nullable(), by: z.string(), at })),
});
/**
 * One node of a flow. `parentId` is required (publish_flow orders parents first); every id that can name another ticket is
 * nullable because the caller may not see it. A member the server adds and this schema does not name is stripped, so it can
 * never carry an id past `toFlowAnswer`.
 */
export const flowNodeSchema = z.object({
  id: z.string(), key: z.string().nullable(), draft: z.boolean(), title: z.string(), parentId: z.string().nullable(),
  kind: z.enum(['ticket', 'decision']),
  // the domain's category enum, imported and not restated: this seam relays a category and never reads what one means (29.150)
  state: z.object({ id: z.string(), name: z.string(), category: stateCategorySchema }),
  assigneeId: z.string().nullable(), waitForAll: z.boolean(),
  estimate: z.number().int().nullable(), reworkEstimate: z.number().int().nullable(), round: z.number().int().min(1),
  outcome: z.string().nullable(), passes: z.array(passRecord),
  // a hole's resolution has no outcome: the server withholds a hidden Decision's branch name with its id (29.449)
  resolution: z.object({ kind: z.literal('not-taken'), decisionTicketId: z.string().nullable(), outcome: z.string().optional(), pass: z.number().int() }).nullable(),
  alternates: z.array(z.object({ viaDecisionId: z.string().nullable(), outcome: z.string(), firstTicketId: z.string().nullable() })),
  periods: z.array(z.object({ start: at, end: at.nullable(), pass: z.number().int() })),
  planned: z.array(z.object({ pass: z.number().int(), start: z.string(), end: z.string(), basis: z.enum(['explicit', 'chained']), pruned: z.boolean() })),
  actual: z.object({ start: at, end: at.nullable() }).nullable(),
  tray: z.string().nullable(),
  notes: z.array(z.object({ id: z.string(), title: z.string() })),
});
export const flowWireSchema = z.object({
  flowId: z.string(), truncated: z.boolean(), start: z.array(z.string()), end: z.array(z.string()),
  nodes: z.array(flowNodeSchema),
  edges: z.array(z.object({ kind: z.enum(['leads_to', 'blocks']), from: z.string(), to: z.string(), label: z.string().nullable(), loop: z.boolean(), taken: z.number().int().min(0) })),
  autoMoves: z.array(z.object({ ticketId: z.string(), at, kind: z.enum(['led-to', 'reopened-by-flow', 'branch-not-taken']), becauseTicketId: z.string().nullable(), pass: z.number().int().nullable() })),
  draftCount: z.number().int().min(0),
});
export type FlowWire = z.infer<typeof flowWireSchema>;

/** A route's answer, parsed. A missing or mistyped member is a version mismatch between this tool and the server, said so (T3, T4, T5 use it too). */
export function parseWire<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, wire: unknown, what: string): T {
  const parsed = schema.safeParse(wire);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw new Error(`the ${what} answer is not the shape this tool reads (${issue?.path.join('.') ?? 'unknown'}: ${issue?.message ?? 'invalid'}). This is a server mismatch, not something a retry fixes.`);
}

/** Graph Part 4: the three range reads of the timeline (spec §4). Probe S7. */
export const TIMELINE_INDEX_PATH = '/v1/timeline/index';
export const TIMELINE_CHUNK_PATH = '/v1/timeline/chunk';
export const TIMELINE_TRAY_PATH = '/v1/timeline/tray';

export type TimelineScope = { workspaceIds: string[]; projectIds: string[]; mine: boolean };
/** `ws` / `proj` are sorted so the same scope is always the same query (the app's cache key is the sorted scope). */
export function timelineQuery(scope: TimelineScope, extra: Record<string, string> = {}): string {
  const query = new URLSearchParams();
  query.set('ws', [...scope.workspaceIds].sort().join(','));
  if (scope.projectIds.length > 0) query.set('proj', [...scope.projectIds].sort().join(','));
  query.set('mine', scope.mine ? '1' : '0');
  for (const [k, v] of Object.entries(extra)) query.set(k, v);
  return query.toString();
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timelineSegment = z.object({ start: day, end: day, pass: z.number().int().nullable(), type: z.enum(['actual', 'planned', 'ghost', 'stub']), earlier: z.number().int().optional() }); // `earlier`: the `+N earlier` summary of a ticket with more than 8 passes (`pass: 0`, TG-9). 'stub': a never-started Not-taken ticket's close day (owner ruling O3, TG-10)
export const timelineIndexSchema = z.object({
  today: day,
  /** Part 4's PR-0 cut: `null`, or how many older items were dropped and before which day. */
  truncated: z.object({ dropped: z.number().int().min(0), before: day }).nullable(),
  items: z.array(z.object({
    id: z.string(), key: z.string().nullable(), draft: z.boolean(), kind: z.enum(['ticket', 'decision']), lane: z.string(),
    segments: z.array(timelineSegment),
    pin: z.object({ notes: z.number().int().min(0), attachments: z.number().int().min(0) }),
    // a hidden Decision's outcome is withheld with its id (the index serves it the way a flow hole is served, 29.449): `outcome` is then absent
      resolution: z.object({ kind: z.literal('not-taken'), decisionTicketId: z.string().nullable(), outcome: z.string().optional(), pass: z.number().int() }).nullable(),
    category: stateCategorySchema, flowId: z.string().nullable(),
  })),
  flows: z.array(z.object({ id: z.string(), nodes: z.array(z.object({ id: z.string() })), edges: z.array(z.object({ kind: z.string(), from: z.string(), to: z.string() })) })),
  tray: z.object({ count: z.number().int().min(0) }),
});
export const timelineChunkSchema = z.object({
  items: z.array(z.object({
    /** Part 4's `TimelineDetail`: the state's id and name; its category rides the index entry. */
    id: z.string(), title: z.string(), stateId: z.string(), stateName: z.string(),
    basis: z.enum(['explicit', 'chained']).nullable(),
  })),
  nextCursor: z.string().nullable(),
});
export const timelineTraySchema = z.object({
  items: z.array(z.object({ id: z.string(), key: z.string().nullable(), title: z.string(), reason: z.string() })),
  nextCursor: z.string().nullable(),
});
export type TimelineIndex = z.infer<typeof timelineIndexSchema>;

/** Graph Part 3 T11: the Decide door (see the plan's T4 header). Probe S5. */
export const DECIDE_PATH = (workspaceId: string, ticketId: string): string => `/v1/workspaces/${enc(workspaceId)}/tickets/${enc(ticketId)}/decide`;
/** Part 3 T11 `DecidePlanRead`: named only for the caller's own walk; `blocked.ticketId` is null when the blocker is hidden, `blocked.sentence` is the engine's reason text (ruling P3). */
export const decideDoorPlanSchema = z.object({
  plan: z.object({
    moves: z.array(z.object({ ticketId: z.string(), kind: z.enum(['reopen', 'backlog', 'not-taken']) })),
    hiddenMoves: z.boolean(),
    started: z.array(z.string()),
    blocked: z.object({ ticketId: z.string().nullable(), reason: z.string(), sentence: z.string().min(1) }).nullable(),
  }),
});
export type DecideDoorPlan = z.infer<typeof decideDoorPlanSchema>['plan'];
/** Part 3 T11's write answer (ruling P2): what it filed, the pass the choice landed in, and the revision it made (null for a new pass). */
export const decideFiledSchema = z.object({
  filed: z.array(z.string()).min(1),
  pass: z.number().int().min(1),
  revised: z.object({ from: z.string().nullable(), to: z.string().nullable() }).nullable(),
});

/**
 * POST to the Decide door with its refusals in the server's own words. The door answers `{rule, reason}` with no `status`
 * (409 for a stale `from`, 422 for the rest, 400 `ingest.<code>`), which `postJson` would print as raw JSON, and the shared
 * 404 for anything the caller may not see, which `postJson` rethrows. Everything else is rethrown untouched.
 */
export async function postDecide(session: Session, path: string, body: unknown): Promise<unknown> {
  try {
    return await session.post(path, body);
  } catch (error) {
    if (!(error instanceof HttpError)) throw error;
    if (error.status === 404) throw new Error('ticket not found or not visible to you');
    const b = (error.body ?? {}) as Record<string, unknown>;
    if ([400, 409, 422].includes(error.status) && typeof b['rule'] === 'string' && typeof b['reason'] === 'string') throw new Error(`refused by ${b['rule']}: ${b['reason']}`);
    if (error.status === 400 && typeof b['message'] === 'string') throw new Error(b['message']);
    throw error;
  }
}

/** Drafts R48 to R53: the all-or-nothing publish of an ordered set of drafts. Probe S6. */
export const PUBLISH_DRAFTS_PATH = (workspaceId: string): string => `/v1/workspaces/${enc(workspaceId)}/drafts/publish`;
export const publishReplySchema = z.object({ results: z.array(z.object({ ticketId: z.string(), key: z.string() })) });
export const publishRefusalSchema = z.object({
  rule: z.literal('draft.publish-refused'), ticketId: z.string(), cause: z.object({ rule: z.string(), reason: z.string() }),
});
