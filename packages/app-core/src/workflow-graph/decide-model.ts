import { sameLabel, type DecidePlanRead, type FlowNodeRead, type FlowRead } from '@gisik-nokma/domain';
import { formatMoveTime } from './inspector-model.js';
import { nodeLabel, notTakenTooltip } from './flow-sentences.js';

/**
 * The Decision's side of the inspector, as pure functions of a `FlowRead` and of the plan the server answered (DC-6, PS-6, PS-7,
 * PS-8, PS-10). The words are the spec's; none has " — " or " · " in it (23.191), and none uses the banned words (23.190).
 */
export const DECIDE_HEADING = 'Decide';
export const CLEAR_LABEL = 'Clear';
export const KEEP_GOING = 'Keep going';
export const CLOSE_NOT_TAKEN = 'Close as Not taken';
export const HIDDEN_MOVES_COPY = "Some steps you can't see will also move.";
export const PASSES_HEADING = 'Passes';
export const RECORD_ONLY = 'Record the choice only';
export const RECORD_ONLY_NOTE = 'Only the decision is recorded. Nothing else moves until this decision is finished.';

export type DecideChoice = { label: string; chosen: boolean };
export type DecideModel = {
  decisionId: string;
  outcome: string | null;
  /** One button per outgoing label, in the order the inspector lists the links (flow order, a loop last). */
  choices: DecideChoice[];
  canClear: boolean;
  /** Why the control cannot be used, or `null`. */
  disabled: string | null;
};

const refOf = (read: FlowRead, id: string): FlowNodeRead | undefined => read.nodes.find((n) => n.id === id);

/** `null` unless `id` is a Decision in the read. */
export function decideModelOf(read: FlowRead, id: string): DecideModel | null {
  const node = refOf(read, id);
  if (node === undefined || node.kind !== 'decision') return null;
  const rank = new Map(read.order.map((nodeId, index) => [nodeId, index] as const));
  const here = new Set(read.nodes.map((n) => n.id));
  const labelled = read.edges
    .filter((e) => e.kind === 'leads_to' && e.from === id && e.label !== null && here.has(e.to))
    .sort((a, b) => Number(a.loop) - Number(b.loop) || (rank.get(a.to) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.to) ?? Number.MAX_SAFE_INTEGER));
  const choices: DecideChoice[] = [];
  for (const edge of labelled) {
    const label = edge.label as string;
    if (choices.some((c) => sameLabel(c.label, label))) continue;
    choices.push({ label, chosen: node.outcome !== null && sameLabel(node.outcome, label) });
  }
  let disabled: string | null = null;
  if (node.draft) disabled = 'Publish the flow before choosing.';
  else if (node.resolution !== null) disabled = 'This decision was not taken, so it cannot be decided.';
  else if (choices.length === 0) disabled = 'Name the branches first. Each link from this decision needs a name.';
  return { decisionId: id, outcome: node.outcome, choices, canClear: node.outcome !== null && disabled === null, disabled };
}

export type StartedChoice = 'keep' | 'close';
export type StartedQuestion = { ticketId: string; text: string };
/** The Decision's own finishing move, asked when the workflow has no way from its state to the default finished state (the dry run says so). */
export type FinishQuestion = { text: string; options: Array<{ id: string; label: string }> };
/** What the person chose for it: a finished state's id, `null` for "record the choice only", `undefined` for no answer yet. It is the request's `finishStateId`. */
export type FinishAnswer = string | null | undefined;

export type Confirmation = {
  /** `false`: the choice moves nothing but the Decision, so it is written without asking. */
  needed: boolean;
  /** "This closes GN-152 and GN-153 as Not taken." or `null` when no visible ticket moves. */
  summary: string | null;
  /** The sentence about steps the person cannot see, with no count; `null` when none move. */
  hidden: string | null;
  started: StartedQuestion[];
  /** The sentence for a plan the engine would refuse; when set, nothing can be written. */
  blocked: string | null;
  /** Present ONLY when the Decision cannot reach the default finished state from where it is. */
  finish?: FinishQuestion;
};

function joinAnd(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

const BLOCKED_WORDS: Record<string, string> = {
  'parent-finished': 'sits under a finished parent, so it cannot be moved',
  'child-open': 'still has unfinished work under it, so it cannot be closed',
  'outcome-has-no-branch': 'has no branch for that outcome',
  'no-terminal-state': 'has a workflow with no finished state to close it in',
};

/** PS-6 "Blockers": which ticket stops the choice, in words, and that nothing was changed. A hidden ticket is not named. */
export function blockedText(read: FlowRead, blocked: NonNullable<DecidePlanRead['blocked']>): string {
  const node = blocked.ticketId === null ? undefined : refOf(read, blocked.ticketId);
  const name = node === undefined ? 'A step you cannot see' : `${nodeLabel(node)} ${node.title}`;
  const why = BLOCKED_WORDS[blocked.reason] ?? 'cannot be changed by this choice';
  return `${name} ${why}. Nothing was changed.`;
}

/** The confirmation of PS-6 for a plan the server answered. Moves of tickets that are no longer in the read are not named. */
export function confirmationOf(read: FlowRead, plan: DecidePlanRead): Confirmation {
  const names = (kind: DecidePlanRead['moves'][number]['kind']): string[] =>
    plan.moves.filter((m) => m.kind === kind).flatMap((m) => {
      const node = refOf(read, m.ticketId);
      return node === undefined ? [] : [nodeLabel(node)];
    });
  const reopened = names('reopen');
  const backlog = names('backlog');
  const closed = names('not-taken');
  const clauses = [
    ...(reopened.length === 0 ? [] : [`reopens ${joinAnd(reopened)}`]),
    ...(backlog.length === 0 ? [] : [`puts ${joinAnd(backlog)} back in Backlog`]),
    ...(closed.length === 0 ? [] : [`closes ${joinAnd(closed)} as Not taken`]),
  ];
  const started = plan.started.flatMap((id): StartedQuestion[] => {
    const node = refOf(read, id);
    return node === undefined
      ? []
      : [{ ticketId: id, text: `${nodeLabel(node)} is already in progress on the branch you are leaving. Close it as Not taken, or keep it going?` }];
  });
  const summary = clauses.length === 0 ? null : `This ${joinAnd(clauses)}.`;
  const hidden = plan.hiddenMoves ? HIDDEN_MOVES_COPY : null;
  const blocked = plan.blocked === null ? null : blockedText(read, plan.blocked);
  const finish = plan.finish === undefined ? undefined : finishQuestionOf(plan.finish);
  return {
    needed: summary !== null || hidden !== null || started.length > 0 || blocked !== null || finish !== undefined,
    summary,
    hidden,
    started,
    blocked,
    ...(finish === undefined ? {} : { finish }),
  };
}

/** The question for a Decision that cannot finish by the default move: the finished states it can reach, then recording the choice only. */
function finishQuestionOf(finish: NonNullable<DecidePlanRead['finish']>): FinishQuestion {
  return {
    text:
      finish.options.length === 0
        ? 'This decision has no way to a finished state from where it is. The choice can still be recorded.'
        : 'This decision cannot move straight to its usual finished state from where it is. Where should it finish?',
    options: [...finish.options.map((o) => ({ id: o.id, label: o.name })), { id: RECORD_ONLY_ID, label: RECORD_ONLY }],
  };
}

/** The option id that stands for `finishStateId: null`. Not a state id: the dialog maps it back with `finishStateOf`. */
export const RECORD_ONLY_ID = '@record-only';

/** The request's `finishStateId` for an option picked from a `FinishQuestion` (`null`: record only), `undefined` for no answer. */
export function finishStateOf(optionId: string | undefined): FinishAnswer {
  return optionId === undefined ? undefined : optionId === RECORD_ONLY_ID ? null : optionId;
}

/** Confirm is enabled when nothing blocks the plan and every started ticket has a choice (neither is pre-selected). */
export function canConfirm(confirmation: Confirmation, choices: Readonly<Record<string, StartedChoice | undefined>>, finish?: FinishAnswer): boolean {
  if (confirmation.blocked !== null) return false;
  if (confirmation.finish !== undefined && finish === undefined) return false; // the question is asked and not answered
  if (finish === null) return true; // recorded only: nothing is closed, so no started ticket is asked about
  return confirmation.started.every((q) => choices[q.ticketId] !== undefined);
}

/** The started tickets the person chose to close, in the order they were asked: the request's `closeStarted`. */
export function closeStartedOf(confirmation: Confirmation, choices: Readonly<Record<string, StartedChoice | undefined>>, finish?: FinishAnswer): string[] {
  if (finish === null) return []; // recording only closes nothing (the door refuses a close list with it)
  return confirmation.started.filter((q) => choices[q.ticketId] === 'close').map((q) => q.ticketId);
}

export type PassRow = { pass: number; text: string };

/**
 * PS-10: "Pass 1, Need more info, chosen by Jangjang Sangma, 2 Oct 14:20 (revised from Yes to Need more info, 2 Oct 15:00)". `nameOf` names the
 * person (`null` leaves the name out). Earlier passes are shown, never edited.
 */
export function passRowsOf(node: FlowNodeRead, nameOf: (userId: string) => string | null): PassRow[] {
  const say = (outcome: string | null): string => outcome ?? 'no outcome';
  return node.passes.map((p) => {
    const who = nameOf(p.by);
    const revised = p.revisions.map((r) => ` (revised from ${say(r.from)} to ${say(r.to)}, ${formatMoveTime(r.at)})`).join('');
    return { pass: p.pass, text: `Pass ${p.pass}, ${say(p.outcome)}${who === null ? '' : `, chosen by ${who}`}, ${formatMoveTime(p.at)}${revised}` };
  });
}

export type AlternateRow = { ticketId: string; text: string };

/**
 * PS-7: "Alternate of GN-149 Team assembles pitch deck, via GN-151 Client decides (Need more info)". One line per other branch of a
 * Decision this ticket is on exactly one branch of; a branch whose first ticket the viewer cannot see is not named.
 */
export function alternateRowsOf(read: FlowRead, node: FlowNodeRead): AlternateRow[] {
  return node.alternates.flatMap((alt): AlternateRow[] => {
    const first = refOf(read, alt.firstTicketId);
    if (first === undefined) return [];
    const via = refOf(read, alt.viaDecisionId);
    const where = via === undefined ? '' : `, via ${nodeLabel(via)} ${via.title}`;
    return [{ ticketId: first.id, text: `Alternate of ${nodeLabel(first)} ${first.title}${where} (${alt.outcome})` }];
  });
}

export type DecisionExtras = {
  decide: DecideModel | null;
  passes: PassRow[];
  alternates: AlternateRow[];
  /** PS-8: "Not taken, pass 1, via GN-151 Client decides (chose Yes)" for a ticket closed Not taken. */
  resolution: string | null;
};

/** Everything WG-3 adds for the selected ticket beyond T8's inspector model. `null` if it is not in the read. */
export function decisionExtrasOf(read: FlowRead, id: string, nameOf: (userId: string) => string | null): DecisionExtras | null {
  const node = refOf(read, id);
  if (node === undefined) return null;
  const byId = new Map(read.nodes.map((n) => [n.id, n] as const));
  return {
    decide: decideModelOf(read, id),
    passes: node.kind === 'decision' ? passRowsOf(node, nameOf) : [],
    alternates: alternateRowsOf(read, node),
    resolution: node.resolution === null ? null : notTakenTooltip(node, byId),
  };
}
