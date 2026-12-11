import { z } from 'zod';
import { displayName } from './display-name.js';
import { flowCauseSchema } from './flow/causes.js';

export const stateCategorySchema = z.enum(['open', 'active', 'terminal']);
export type StateCategory = z.infer<typeof stateCategorySchema>;

export const workflowStateSchema = z.object({
  id: z.string().min(1),
  // A state's name is a board column's header: P15's refinement (E6-20).
  name: displayName,
  category: stateCategorySchema,
  // Amendment 9 (coordination doc): additive flag the attention strip's
  // "blocked" bucket reads — templates set it on their Blocked states, the
  // builder exposes it as a checkbox; category stays one of the three.
  blocked: z.boolean().optional(),
  /**
   * Starting-status design (2026-09-23): whether a NEW ticket may be born
   * here. ABSENT MEANS TRUE, mirroring `blocked` — every state authored
   * before this field existed allowed creation, so an additive field must
   * not narrow what those states already permit. The builder writes the key
   * ONLY when `false` (mirror `blocked`'s own asymmetry), and this schema is
   * what makes it survive `workflowDefinedPayloadSchema`'s non-strict parse
   * at publish rather than being stripped as an undeclared key.
   *
   * Read through `isCreatableState` (`workflow-helpers.ts`), never directly:
   * that helper also excludes the universal Backlog state, which this flag
   * alone says nothing about. A `terminal` state IS creatable (born finished,
   * owner ruling 2026-12-11), so this flag is the author's opt-out for one.
   */
  creatable: z.boolean().optional(),
});
export type WorkflowState = z.infer<typeof workflowStateSchema>;

export const ruleSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('restrict-to'),
    assignee: z.boolean().optional(),
    roles: z.array(z.string()).optional(),
    userIds: z.array(z.string()).optional(),
  }),
  z.object({ kind: z.literal('require-comment') }),
  z.object({ kind: z.literal('require-evidence') }),
  z.object({ kind: z.literal('require-field'), field: z.string().min(1) }),
  z.object({
    kind: z.literal('require-different-user'),
    thanActorOf: z.object({ to: z.string().min(1) }),
  }),
]);
export type Rule = z.infer<typeof ruleSchema>;

export const transitionSchema = z.object({
  from: z.string().min(1), // a state id, or '*' for "from any state"
  to: z.string().min(1),
  rules: z.array(ruleSchema),
});
export type Transition = z.infer<typeof transitionSchema>;

/**
 * THE UNIVERSAL STATE (backlog/closed spec §1.1, 2026-09-17). Every workflow
 * has a Backlog BEFORE its own initial state without declaring it: new tickets
 * are born there (§1.3), the board never shows it, the Backlog tab does. The id
 * is reserved — `validateWorkflowDef` refuses a definition that declares it —
 * so no authored state can collide with it, and `foldStateIdForward` treats it
 * as never dropped, so no republish can strand a ticket that sits in it.
 *
 * Consumers that need the FULL state or edge set read the two helpers below
 * instead of `def.states`/`def.transitions`: the engine's edge resolution, the
 * client's `transitionOptions`, the precheck. A consumer that reads the raw
 * arrays sees only what the workflow AUTHORED — correct for the builder and
 * the validator, wrong for anything that decides whether a move is legal.
 */
export const BACKLOG_STATE_ID = 'backlog';
export const BACKLOG_STATE: WorkflowState = { id: BACKLOG_STATE_ID, name: 'Backlog', category: 'open' };

/** `def.states` plus `BACKLOG_STATE`, always last. Pure. */
export function statesWithBacklog(def: WorkflowDef): WorkflowState[] {
  return [...def.states, BACKLOG_STATE];
}

/**
 * The universal edges: Start (`backlog → def.initialStateId`) and Send to
 * backlog (`s → backlog` for every declared NON-terminal `s`, in declared
 * order). A terminal ticket cannot go to backlog — finished, not parked. No
 * rules, ever: a workflow cannot gate its own Start edge; the first DECLARED
 * edge out of the initial state keeps whatever rules it has.
 */
export function universalTransitions(def: WorkflowDef): Transition[] {
  const start: Transition = { from: BACKLOG_STATE_ID, to: def.initialStateId, rules: [] };
  const sendBack = def.states
    .filter((state) => state.category !== 'terminal')
    .map((state): Transition => ({ from: state.id, to: BACKLOG_STATE_ID, rules: [] }));
  return [start, ...sendBack];
}

/** `def.transitions` followed by `universalTransitions(def)`. Pure. */
export function transitionsWithBacklog(def: WorkflowDef): Transition[] {
  return [...def.transitions, ...universalTransitions(def)];
}

export const workflowDefSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().min(1),
  name: displayName,
  initialStateId: z.string().min(1),
  states: z.array(workflowStateSchema),
  transitions: z.array(transitionSchema),
});
export type WorkflowDef = z.infer<typeof workflowDefSchema>;

export const stateMappingSchema = z.record(z.string(), z.string());

/**
 * The payload of a `workflow.defined` event: the full definition, plus — when
 * this version drops states an earlier version had — a mapping from each
 * dropped state id to its replacement in this version. Publishing cannot see
 * which tickets sit in which state, so the mapping is required for every
 * dropped state whether or not anything is standing in it.
 *
 * Deliberately NOT `.strict()`, unlike the seed vocabulary's payloads. Not
 * strict means strip, not permissive: a key this schema does not declare is
 * dropped here rather than refused, so a newer client's additive field costs
 * that one field instead of the whole publish. What keeps `stateMapping` is
 * that it is DECLARED in the `.extend()` below — that, and not the absent
 * `.strict()`, is what `hasStateMapping` and the proj_workflows round-trip
 * rest on.
 */
export const workflowDefinedPayloadSchema = workflowDefSchema.extend({
  stateMapping: stateMappingSchema.optional(),
});
export type WorkflowDefinedPayload = z.infer<typeof workflowDefinedPayloadSchema>;

/** A published definition as stored and served: structurally a WorkflowDef, possibly carrying its stateMapping. */
export type PublishedWorkflowDef = WorkflowDefinedPayload;

/** Narrow a WorkflowDef to one that carries a stateMapping — no casts at call sites. */
export function hasStateMapping(
  def: WorkflowDef,
): def is WorkflowDef & { stateMapping: Record<string, string> } {
  const candidate = def as WorkflowDef & { stateMapping?: unknown };
  return typeof candidate.stateMapping === 'object' && candidate.stateMapping !== null;
}

export type FoldedState = { ok: true; stateId: string } | { ok: false; unmappedStateId: string };

/**
 * Walk ONE state id forward from the version whose vocabulary it is written in
 * to `latest`, following each intermediate version's stateMapping. Pure: it
 * asks for definitions through `intermediate` rather than fetching them, so
 * the async ctx-driven caller in the rule engine and the synchronous callers
 * that already hold every version share one implementation.
 *
 * `intermediate(version)` is consulted only for versions strictly between
 * `fromVersion` and `latest.version`; `latest` answers for its own version and
 * for the final containment check (which is what catches a ticket already at
 * the latest version whose state id the definition no longer has). A version
 * the caller cannot supply returns `null` and the walk stops there.
 *
 * On failure it reports the id at the point the chain broke, not the id it
 * started from — that is the id a refusal must name.
 *
 * THE ONE VERSION WALK. Every caller in the monorepo goes through this
 * function: the engine's resolveStateIdForward and require-different-user
 * (`@gisik-nokma/rule-engine`), the server's proj_tickets refresh-on-publish
 * (Plan 3), and the offline replica's fold on workflow.defined (Plan 10).
 * A second walk is a second set of rounding errors, and the two engines are
 * only interchangeable while they round identically.
 */
export function foldStateIdForward(
  stateId: string,
  fromVersion: number,
  latest: WorkflowDef,
  intermediate: (version: number) => WorkflowDef | null,
): FoldedState {
  // Backlog is universal (spec §1.4): in no version's `states`, dropped by
  // none, so it folds to itself across any chain — including one with holes,
  // which is why this returns before the version walk rather than inside it.
  if (stateId === BACKLOG_STATE_ID) return { ok: true, stateId };
  let current = stateId;
  for (let version = fromVersion + 1; version <= latest.version; version += 1) {
    const def = version === latest.version ? latest : intermediate(version);
    if (def === null) return { ok: false, unmappedStateId: current };
    if (def.states.some((state) => state.id === current)) continue;
    const mapped = hasStateMapping(def) ? def.stateMapping[current] : undefined;
    if (mapped === undefined) return { ok: false, unmappedStateId: current };
    current = mapped;
  }
  if (!latest.states.some((state) => state.id === current)) {
    return { ok: false, unmappedStateId: current };
  }
  return { ok: true, stateId: current };
}

/**
 * The payload of a `ticket.transitioned` event. The current state is NOT part
 * of the payload: the engine evaluates against the authoritative current
 * state, so a stale client claim refuses as an illegal transition rather than
 * silently landing. The event type itself is registered by Plan 3; the schema
 * lives here because the engine parses it.
 */
export const ticketTransitionedPayloadSchema = z.object({
  to: z.string().min(1),
  comment: z.object({ text: z.string() }).optional(),
  evidenceAttachmentId: z.string().optional(),
  // Owner decision (2026-08-20, coordination doc): provenance for a parent
  // reopened because it acquired live work; boards render "reopened, live work
  // added" from it. Opaque to rules EXCEPT the three flow kinds (wtg2 T8,
  // `flow/causes.ts`), which `rule-engine/src/checks/flow-cause.ts` polices: only
  // the flow actor may file one, and two of them unlock undeclared moves (PS-11).
  // A plain `z.union`: the old arm is not strict, the flow arms are.
  cause: z.union([z.object({ kind: z.literal('reopened-for-child'), childTicketId: z.string() }), flowCauseSchema]).optional(),
});
export type TicketTransitionedPayload = z.infer<typeof ticketTransitionedPayloadSchema>;
