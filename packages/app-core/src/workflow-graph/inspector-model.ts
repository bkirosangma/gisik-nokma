import type { FlowAutoMoveRead, FlowEdgeRead, FlowNodeRead, FlowRead, StateCategory } from '@gisik-nokma/domain';
import { nodeLabel } from './flow-sentences.js';

/** A ticket named in a sentence or a row: its key (or "Draft") and its title. */
export type InspectorRef = { id: string; label: string; title: string };

export type LinkRow = {
  /** The edge's id (`source>target`), the key for relabel and remove. */
  edgeId: string;
  other: InspectorRef;
  label: string | null;
  loop: boolean;
};

export type AutoMoveRow = { ticketId: string; at: string; text: string };

export type InspectorModel = {
  id: string;
  ref: string;
  /** "Decision" for a Decision; an ordinary ticket shows no type chip. */
  typeLabel: 'Decision' | null;
  title: string;
  draft: boolean;
  state: { name: string; category: StateCategory };
  assignee: string | null;
  /** "2 Oct": the IST day. */
  due: string | null;
  /** WG-3's plain sentence: where the ticket will move by itself, or the state it is in. */
  sentence: string;
  /** The switch is drawn only when something leads here (otherwise there is nothing to wait for). */
  waitForAll: { shown: boolean; on: boolean };
  comesAfter: LinkRow[];
  leadsTo: LinkRow[];
  /** ES-5: for a ticket in a loop body, or in round 2 or more. */
  reworkEstimate: { shown: boolean; value: number | null };
  /** True for a Decision: the inspector draws its Decide control from `decisionExtrasOf`. */
  isDecision: boolean;
  /** The flow's last five automatic moves, newest first (the same list for every selection). */
  autoMoves: AutoMoveRow[];
};

const refOf = (node: FlowNodeRead): InspectorRef => ({ id: node.id, label: nodeLabel(node), title: node.title });

function forwardAdjacency(read: FlowRead): { out: Map<string, string[]>; into: Map<string, string[]> } {
  const out = new Map<string, string[]>();
  const into = new Map<string, string[]>();
  const ids = new Set(read.nodes.map((n) => n.id));
  for (const e of read.edges) {
    if (e.kind !== 'leads_to' || e.loop || !ids.has(e.from) || !ids.has(e.to)) continue;
    out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
    into.set(e.to, [...(into.get(e.to) ?? []), e.from]);
  }
  return { out, into };
}

function reach(from: string, adjacency: Map<string, string[]>): Set<string> {
  const seen = new Set<string>();
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.pop()!;
    for (const next of adjacency.get(id) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

/**
 * PS-1: the loop body of every back edge `D to T`: `T`, `D`, and every ticket on a forward path from `T` to `D` (reachable from `T`
 * AND reaching `D`, over forward edges). A ticket that merely passes through without reaching `D` is not in it.
 */
export function loopBodyIds(read: FlowRead): Set<string> {
  const { out, into } = forwardAdjacency(read);
  const ids = new Set(read.nodes.map((n) => n.id));
  const body = new Set<string>();
  for (const e of read.edges) {
    if (e.kind !== 'leads_to' || !e.loop || !ids.has(e.from) || !ids.has(e.to)) continue;
    const fromTarget = reach(e.to, out);
    const toDecision = reach(e.from, into);
    body.add(e.to);
    body.add(e.from);
    for (const id of fromTarget) if (toDecision.has(id)) body.add(id);
  }
  return body;
}

function joinWith(parts: readonly string[], word: 'and' | 'or'): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} ${word} ${parts[parts.length - 1]}`;
}

/**
 * WG-3: "Moves to To do when GN-150 closes. Nobody has to move it." for a Backlog ticket with something leading here; otherwise
 * the state it is in. A Decision's branch says what it waits for ("GN-151 chooses Yes"). With the switch on the parts are joined
 * with "and" (it waits for all of them), off with "or" (any one moves it).
 */
export function stateSentence(read: FlowRead, node: FlowNodeRead): string {
  if (node.draft) return 'A draft. Only you can see it until the flow is published.';
  if (node.state.id !== 'backlog') return `Currently ${node.state.name}.`;
  const byId = new Map(read.nodes.map((n) => [n.id, n] as const));
  const incoming = read.edges.filter((e) => e.kind === 'leads_to' && !e.loop && e.to === node.id && byId.has(e.from));
  if (incoming.length === 0) return 'In Backlog.';
  const parts = incoming.map((e) => {
    const source = byId.get(e.from)!;
    return source.kind === 'decision' && e.label !== null ? `${nodeLabel(source)} chooses ${e.label}` : `${nodeLabel(source)} closes`;
  });
  return `Moves to ${node.initialStateName} when ${joinWith(parts, node.waitForAll ? 'and' : 'or')}. Nobody has to move it.`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2 Oct 18:04", in India Standard Time (ES-4: a day is never the device's). `iso` is an instant. */
export function formatMoveTime(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + 5.5 * 3_600_000);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${shifted.getUTCDate()} ${MONTHS[shifted.getUTCMonth()]} ${hh}:${mm}`;
}

/** "2 Oct" for an IST day `2026-10-02`. */
export function formatDay(day: string): string {
  const [, month, date] = /^\d{4}-(\d{2})-(\d{2})$/.exec(day) ?? [];
  if (month === undefined || date === undefined) return day;
  return `${Number(date)} ${MONTHS[Number(month) - 1] ?? month}`;
}

export const AUTO_MOVES_SHOWN = 5;

function because(move: FlowAutoMoveRead, byId: ReadonlyMap<string, FlowNodeRead>): string {
  const cause = move.becauseTicketId === null ? undefined : byId.get(move.becauseTicketId);
  // planner ruling 2026-10-04: T8-Q1 — a hidden Decision's clause has a verb, and names neither its title nor its outcome (spec :545).
  if (cause === undefined) return move.kind === 'led-to' ? "a step you can't see was closed" : "a decision you can't see was made";
  const pass = move.pass === null || move.pass < 1 ? '' : ` (pass ${move.pass})`;
  if (move.kind === 'led-to') {
    return cause.kind === 'decision' && move.outcome !== null ? `${nodeLabel(cause)} chose ${move.outcome}` : `${nodeLabel(cause)} was closed`;
  }
  return `${nodeLabel(cause)} chose ${move.outcome ?? 'an outcome'}${pass}`;
}

/** WG-3's "Automatic moves in this flow": one sentence per move, newest first, at most five. Moves of tickets outside the read are skipped. */
export function autoMoveRows(read: FlowRead): AutoMoveRow[] {
  const byId = new Map(read.nodes.map((n) => [n.id, n] as const));
  return [...read.autoMoves]
    .filter((m) => byId.has(m.ticketId))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, AUTO_MOVES_SHOWN)
    .map((move) => {
      const node = byId.get(move.ticketId)!;
      const lead = nodeLabel(node);
      const verb =
        move.kind === 'led-to' ? `Moved to ${node.initialStateName} automatically` : move.kind === 'reopened-by-flow' ? 'Reopened by the flow' : 'Closed as not taken';
      const when = formatMoveTime(move.at);
      return { ticketId: move.ticketId, at: move.at, text: `${lead} ${verb}, because ${because(move, byId)}, ${when}` };
    });
}

function rowsOf(read: FlowRead, edges: readonly FlowEdgeRead[], side: 'from' | 'to'): LinkRow[] {
  const byId = new Map(read.nodes.map((n) => [n.id, n] as const));
  const rank = new Map(read.order.map((id, i) => [id, i] as const));
  const otherSide = side === 'from' ? 'to' : 'from';
  return edges
    .filter((e) => byId.has(e[otherSide]))
    .map((e): LinkRow => ({ edgeId: e.id, other: refOf(byId.get(e[otherSide])!), label: e.label, loop: e.loop }))
    .sort(
      (a, b) =>
        Number(a.loop) - Number(b.loop) || (rank.get(a.other.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.other.id) ?? Number.MAX_SAFE_INTEGER),
    );
}

/** Everything the inspector shows for one selected ticket (WG-3). The Decision's side (the Decide control, the passes, the alternate branches and the Not-taken line) is `decisionExtrasOf` in `decide-model.ts`. `null` if it is not in the read. */
export function inspectorOf(read: FlowRead, id: string): InspectorModel | null {
  const node = read.nodes.find((n) => n.id === id);
  if (node === undefined) return null;
  const flow = read.edges.filter((e) => e.kind === 'leads_to');
  const comesAfter = rowsOf(read, flow.filter((e) => e.to === id && !e.loop), 'to');
  const leadsTo = rowsOf(read, flow.filter((e) => e.from === id), 'from');
  const inLoop = loopBodyIds(read).has(id);
  return {
    id,
    ref: nodeLabel(node),
    typeLabel: node.kind === 'decision' ? 'Decision' : null,
    title: node.title,
    draft: node.draft,
    state: { name: node.state.name, category: node.state.category },
    assignee: node.assigneeName,
    due: node.dueDate === null ? null : formatDay(node.dueDate),
    sentence: stateSentence(read, node),
    waitForAll: { shown: comesAfter.length > 0, on: node.waitForAll },
    comesAfter,
    leadsTo,
    reworkEstimate: { shown: inLoop || node.round >= 2, value: node.reworkEstimate },
    isDecision: node.kind === 'decision',
    autoMoves: autoMoveRows(read),
  };
}
