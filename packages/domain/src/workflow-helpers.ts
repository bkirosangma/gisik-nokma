import type { StateCategory, WorkflowDef } from './workflow.js';
import { BACKLOG_STATE_ID, statesWithBacklog } from './workflow.js';
import { DECISION_TYPE_ID } from './ticket-types.js';

/**
 * The category a workflow definition gives one of its state ids, or `undefined`
 * when the definition has no such state — including the universal Backlog,
 * category open — spec §1.1.
 *
 * `TicketState.stateCategory` is denormalized from the ticket's workflow so the
 * parent-terminal invariant needs no per-child workflow lookup
 * (`entity-state.ts:13-14`). Denormalized means *derived*, and this is the one
 * derivation: every place that writes a `stateCategory` — the reducer on
 * creation, on transition and on rebind, and the refresh-on-publish fold — asks
 * this function rather than reaching into `def.states` itself, so a ticket's
 * category cannot come to mean something the workflow does not say.
 *
 * `undefined` rather than a throw: the callers differ on what a missing state
 * means (a broken replay, a corrupt publish, a fold that stranded), and each
 * says so in its own words. A throw here would flatten three faults into one.
 */
export function stateCategoryOf(def: WorkflowDef, stateId: string): StateCategory | undefined {
  return statesWithBacklog(def).find((state) => state.id === stateId)?.category;
}

/**
 * THE ONE HELPER, USED EVERYWHERE (starting-status design, 2026-09-23): can a
 * NEW ticket be born in this state? Four conditions, all of which must hold:
 * the state exists in `def.states`, it is not the universal Backlog (a
 * backlog ticket has no starting status — spec's own ruling), and its `creatable` flag
 * is not `false` (absent or `true` both allow it). A TERMINAL state IS creatable (owner ruling
 * 2026-12-11, "Allow creating into Done"): the ticket is born finished, which `bornFinishedBlock`
 * below narrows for the two things a birth must not do (decide, or skip an authored rule).
 *
 * Every caller that decides whether a ticket may start somewhere — the
 * reducer's `bornIn`, the rule engine's `ticket.created` check, the client
 * precheck, a board column's empty-state Add button, and the New-ticket
 * form's status options — asks THIS function and nothing else, so "can this
 * ticket start here" cannot come to mean five slightly different things
 * across five call sites.
 *
 * Deliberately reads `def.states` rather than `statesWithBacklog(def)`: the
 * backlog exclusion above is answered by the id check, and looking the id up
 * in the authored array is what makes an unknown id (one neither authored nor
 * the universal one) answer `false` rather than throw.
 */
export function isCreatableState(def: WorkflowDef, stateId: string): boolean {
  if (stateId === BACKLOG_STATE_ID) return false;
  const state = def.states.find((candidate) => candidate.id === stateId);
  if (state === undefined) return false;
  return state.creatable !== false;
}

/** Why a ticket cannot be BORN in a finished state: a Decision finishes by deciding; the finish would carry authored rules. */
export type BornFinishedBlock = 'decision' | 'rules';

/**
 * Born finished (owner ruling 2026-12-11): what stops THIS type being created in THIS state. `null` for a state that is not
 * terminal (the question is not asked) and for a finish nothing stands in the way of.
 *
 * - `'decision'`: a Decision's finish IS the act of deciding (`ticket.decided`, with its outcome), so it cannot be born done.
 * - `'rules'`: a birth is "created in the initial state and finished by the same person at the same instant", and a finish
 *   from the initial state may carry authored rules (restrict-to, require-comment/evidence/field, require-different-user).
 *   A birth that skipped them would be a way round them (the `workflow_rebound` reasoning), so the edge a finish would
 *   take, the declared initial-state edge or else the any-state edge, must be rule-free. No such edge declared: nothing to skip.
 */
export function bornFinishedBlock(def: WorkflowDef, stateId: string, typeId: string): BornFinishedBlock | null {
  if (stateCategoryOf(def, stateId) !== 'terminal') return null;
  if (typeId === DECISION_TYPE_ID) return 'decision';
  const edge =
    def.transitions.find((t) => t.from === def.initialStateId && t.to === stateId) ??
    def.transitions.find((t) => t.from === '*' && t.to === stateId);
  return edge !== undefined && edge.rules.length > 0 ? 'rules' : null;
}
