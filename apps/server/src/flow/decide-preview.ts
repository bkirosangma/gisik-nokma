import {
  sameLabel,
  transitionsWithBacklog,
  type DecideMoveKind,
  type DecideMoveRead,
  type DecideFinishRead,
  type DecidePlanRead,
  type DecideRevisionRead,
  type FlowEdge,
  type FlowNode,
  type PassRecord,
  type SettlePlan,
  type WorkflowDef,
} from '@gisik-nokma/domain';
// planner ruling 2026-10-04: T11-Q2 — the refusal sentences are the engine's own (Part 2 T5's builders, exported from the package index)
import { REFUSALS, sameOutcomeRefusal, staleFromRefusal, unknownOutcomeRefusal } from '@gisik-nokma/rule-engine';

/**
 * The Decide door's pure half (PS-6, DC-4): what the request may ask, what a plan looks like to ONE viewer, and the plan's inputs.
 * It imports no database and no clock; the route composes it with `readFlow` and `planSettle`.
 */

/** `finishStateId`: omitted = the first-declared terminal state (D-W3-44); `null` = record the outcome only; a string = that terminal state (D-W3-53). */
export type DecideBody = { outcome: string | null; from?: string | null; closeStarted?: string[]; dryRun?: boolean; finishStateId?: string | null };

export type DecideRefusal = { status: 409 | 422; rule: string; reason: string };

/**
 * The refusals a dry run must give in the engine's own words (the engine judges the real write; a preview that says "fine" for
 * what the engine refuses would be a lie). Order: not a Decision, stale `from`, unknown outcome, same outcome: `checkTicketDecided`'s
 * order. An absent `from` is `null`, "no outcome seen" (spec DC-4), exactly as the engine reads it (planner ruling 2026-10-04: T11-Q1).
 */
export function decideRefusal(node: FlowNode, edges: readonly FlowEdge[], body: DecideBody): DecideRefusal | null {
  // planner ruling 2026-10-04: T11-Q2 — the engine's sentence, not a second spelling
  if (!node.isDecision) return { status: 422, rule: 'decision.not-a-decision', reason: REFUSALS['decision.not-a-decision'] };
  // planner ruling 2026-10-04: T11-Q1 — `body.from ?? null`: an absent `from` is "no outcome seen" (DC-4), as `checkTicketDecided` reads it
  if (!sameOutcome(body.from ?? null, node.outcome)) {
    return { status: 409, rule: 'decision.stale-from', reason: staleFromRefusal(node.outcome) };
  }
  const labels = [...new Set(edges.filter((e) => e.sourceId === node.id && e.label !== null).map((e) => e.label as string))];
  if (body.outcome !== null && !labels.some((label) => sameLabel(label, body.outcome))) {
    return {
      status: 422,
      rule: 'decision.unknown-outcome',
      reason: unknownOutcomeRefusal(body.outcome, labels), // planner ruling 2026-10-04: T11-Q2
    };
  }
  if (sameOutcome(body.outcome, node.outcome)) return { status: 422, rule: 'decision.same-outcome', reason: sameOutcomeRefusal(node.outcome) }; // planner ruling 2026-10-04: T11-Q2
  // Record only (D-W3-53): an unfinished Decision stays where it is, so nothing settles and nothing can be closed.
  if (body.finishStateId === null && node.category !== 'terminal' && (body.closeStarted ?? []).length > 0) {
    return { status: 422, rule: 'decision.bad-close-started', reason: 'Nothing is closed when the decision is only recorded.' };
  }
  return null;
}

/**
 * A named finish state (D-W3-53): a terminal state of the Decision's workflow (the version it is folded to) with a transition into it from the
 * Decision's current state (a `*` transition counts; the universal Backlog edges never lead into a terminal state).
 */
export function finishRefusal(def: WorkflowDef, stateId: string, finishStateId: string): DecideRefusal | null {
  const state = def.states.find((s) => s.id === finishStateId);
  if (state === undefined || state.category !== 'terminal') {
    return { status: 422, rule: 'decision.bad-finish-state', reason: "Choose a finished state of this decision's workflow." };
  }
  return canReach(def, stateId, finishStateId) ? null : { status: 422, rule: 'decision.bad-finish-state', reason: `This decision cannot move to ${state.name} from where it is.` };
}

function canReach(def: WorkflowDef, stateId: string, to: string): boolean {
  return transitionsWithBacklog(def).some((t) => (t.from === stateId || t.from === '*') && t.to === to);
}

/**
 * The question a dry run owes when the write's default finishing move (the first-declared terminal state) is not reachable from where the
 * Decision is (the default "Simple kanban" has no To do to Done edge, so the write would be refused `illegal-transition`): the terminal states
 * that ARE reachable (possibly none; recording the outcome only is always open). `null` when the default works, so nothing is asked.
 */
export function finishQuestion(def: WorkflowDef, stateId: string, firstTerminalStateId: string | null): DecideFinishRead | null {
  if (firstTerminalStateId !== null && canReach(def, stateId, firstTerminalStateId)) return null;
  return { options: def.states.filter((s) => s.category === 'terminal' && canReach(def, stateId, s.id)).map((s) => ({ id: s.id, name: s.name })) };
}

/** What a record-only dry run answers (D-W3-53): the Decision stays unfinished, so nothing settles. */
export const NOTHING_MOVES: DecidePlanRead = { moves: [], hiddenMoves: false, started: [], blocked: null };

/**
 * The engine's words for a blocked cascade, spelled exactly as Part 2 T16's `cascadeRefusal` spells the write's
 * `422 decision.cascade-blocked` reason (D-W3-55; `flow-decide.test.ts` pins the two equal). `null` = the blocker is not named.
 */
export function blockedSentence(reason: string | null): string {
  return `This choice cannot be applied: ${reason ?? 'a step you cannot see is blocking it'}.`;
}

/**
 * PS-10 for ONE write (D-W3-54): the pass the recorded outcome belongs to (the last pass after the commit) and the revision this write
 * added to it (its revision list grew against the passes read before the write), else null. A first choice and a new pass after a loop
 * open a pass and revise nothing. A committed `ticket.decided` always leaves a pass, so `0` is never answered for one.
 */
export function passAndRevision(before: readonly PassRecord[], after: readonly PassRecord[]): { pass: number; revised: DecideRevisionRead | null } {
  const last = after[after.length - 1];
  if (last === undefined) return { pass: 0, revised: null };
  const prior = before.find((p) => p.pass === last.pass);
  const added = prior !== undefined && last.revisions.length > prior.revisions.length ? last.revisions[last.revisions.length - 1] : undefined;
  return { pass: last.pass, revised: added === undefined ? null : { from: added.from, to: added.to } };
}

function sameOutcome(a: string | null, b: string | null): boolean {
  return a === null || b === null ? a === b : sameLabel(a, b);
}

/**
 * The nodes the plan is computed on: the Decision as it WOULD be once the person's atomic batch commits (DC-5 files the outcome and
 * the finishing transition together), so a Decision still in To do is planned as settled. Clearing keeps the state as it is.
 */
export function proposedNodes(nodes: readonly FlowNode[], decisionId: string, outcome: string | null): FlowNode[] {
  return nodes.map((n) => {
    if (n.id !== decisionId) return n;
    return outcome === null ? { ...n, outcome: null } : { ...n, outcome, category: 'terminal', closed: true };
  });
}

/** One move per ticket, in plan order. A `reopen` is the first half of a pair and counts only when nothing follows it. */
export function movesOf(plan: SettlePlan): DecideMoveRead[] {
  const kinds = new Map<string, DecideMoveKind>();
  for (const step of plan.steps) {
    if (step.kind === 'reopen') {
      if (!kinds.has(step.ticketId)) kinds.set(step.ticketId, 'reopen');
    } else if (step.kind === 'to-initial') kinds.set(step.ticketId, 'reopen');
    else if (step.kind === 'to-backlog') kinds.set(step.ticketId, 'backlog');
    else kinds.set(step.ticketId, 'not-taken');
  }
  return [...kinds].map(([ticketId, kind]) => ({ ticketId, kind }));
}

function blockedRead(blocked: NonNullable<SettlePlan['blocked']>, visible: ReadonlySet<string>, words: string | undefined): NonNullable<DecidePlanRead['blocked']> {
  const shown = visible.has(blocked.ticketId);
  return { ticketId: shown ? blocked.ticketId : null, reason: blocked.reason, sentence: words ?? blockedSentence(shown ? blocked.reason : null) };
}

/**
 * PS-6: the plan, named only for tickets this viewer can see. `words` is the write gate's own sentence for the blocker
 * (`cascadeSentence`, which names the ticket for a viewer who can see it); without it the sentence is spelled from the code alone.
 */
export function previewOf(plan: SettlePlan, visible: ReadonlySet<string>, words?: string): DecidePlanRead {
  const all = movesOf(plan);
  return {
    moves: all.filter((m) => visible.has(m.ticketId)),
    hiddenMoves: all.some((m) => !visible.has(m.ticketId)),
    started: plan.started.filter((id) => visible.has(id)),
    blocked: plan.blocked === null ? null : blockedRead(plan.blocked, visible, words),
  };
}
