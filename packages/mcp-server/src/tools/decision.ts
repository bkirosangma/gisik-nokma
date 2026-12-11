import type { DecideDoorPlan } from './flow-seams.js';

type Moved = { id: string; key: string | null; title: string };
/** The plan as the tool shows it: the door's moves, named. */
export type DecidePlan = { reopened: Moved[]; backToBacklog: Moved[]; closedNotTaken: Moved[]; startedTickets: Moved[]; hiddenMoves: boolean };

/** The door's plan with each ticket named from the caller's own flow read (the door names only tickets on that walk, D-W3-43). */
export function toDecidePlan(door: DecideDoorPlan, nodes: ReadonlyArray<{ id: string; key: string | null; title: string }>): DecidePlan {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const named = (id: string): Moved => {
    const n = byId.get(id);
    return n === undefined ? { id, key: null, title: id } : { id, key: n.key, title: n.title };
  };
  const of = (kind: DecideDoorPlan['moves'][number]['kind']): Moved[] => door.moves.filter((m) => m.kind === kind).map((m) => named(m.ticketId));
  return { reopened: of('reopen'), backToBacklog: of('backlog'), closedNotTaken: of('not-taken'), startedTickets: door.started.map(named), hiddenMoves: door.hiddenMoves };
}

const name = (t: Moved): string => t.key ?? t.title;
const list = (ts: Moved[]): string => ts.map(name).join(', ');

/** The tickets the plan moves, in the order a person reads them: reopened, back to Backlog, closed Not taken. */
export function planTickets(plan: DecidePlan): Array<{ key: string | null; title: string; move: 'reopened' | 'back-to-backlog' | 'closed-not-taken' }> {
  return [
    ...plan.reopened.map((t) => ({ key: t.key, title: t.title, move: 'reopened' as const })),
    ...plan.backToBacklog.map((t) => ({ key: t.key, title: t.title, move: 'back-to-backlog' as const })),
    ...plan.closedNotTaken.map((t) => ({ key: t.key, title: t.title, move: 'closed-not-taken' as const })),
  ];
}

export const hasEffects = (plan: DecidePlan): boolean =>
  plan.reopened.length + plan.backToBacklog.length + plan.closedNotTaken.length > 0 || plan.hiddenMoves;

function joinAnd(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** PS-6's wording: "This reopens GN-143 and puts GN-144 back in Backlog", "Some steps you can't see will also move". */
export function previewSentence(plan: DecidePlan, ctx: { outcome: string | null; revised: boolean }): string {
  const lead = ctx.outcome === null ? 'Clearing the decision' : ctx.revised ? `Changing the decision to "${ctx.outcome}"` : `Choosing "${ctx.outcome}"`;
  const parts: string[] = [];
  if (plan.reopened.length > 0) parts.push(`reopens ${list(plan.reopened)}`);
  if (plan.backToBacklog.length > 0) parts.push(`puts ${list(plan.backToBacklog)} back in Backlog`);
  if (plan.closedNotTaken.length > 0) parts.push(`closes ${list(plan.closedNotTaken)} as Not taken`);
  let sentence = `${parts.length > 0 ? `${lead} ${joinAnd(parts)}.` : `${lead}.`}${plan.hiddenMoves ? " Some steps you can't see will also move." : ''}`;
  if (plan.startedTickets.length > 0) {
    const n = plan.startedTickets.length;
    sentence += ` ${n} started step${n === 1 ? '' : 's'} on the branch being left keep${n === 1 ? 's' : ''} going unless you name ${n === 1 ? 'it' : 'them'} in closeStarted.`;
  }
  return sentence;
}
