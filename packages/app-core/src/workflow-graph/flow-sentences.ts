import type { FlowEdgeRead, FlowNodeRead, FlowRead } from '@gisik-nokma/domain';

/**
 * Every sentence the Workflow graph says about a flow, as pure functions of a `FlowRead`, so the canvas, the accessible list and
 * the tests read the same words. No " — " and no " · " in any string here (23.191 sweeps app-core's source for both).
 */
export const FLOW_EMPTY_COPY = "This ticket isn't in a flow yet. Add what comes next.";
export const FLOW_LIST_HEADING = 'This flow, in order';

/** What a node is called in a sentence: its key, or "Draft" while it has none. */
export function nodeLabel(node: Pick<FlowNodeRead, 'key' | 'draft'>): string {
  return node.draft || node.key === null ? 'Draft' : node.key;
}

export function ticketsInFlowLabel(count: number): string {
  return `${count} ${count === 1 ? 'ticket' : 'tickets'} in this flow`;
}

/** The Publish banner's two halves: the mockup sets `lead` in bold. */
export function draftBanner(count: number): { lead: string; rest: string } {
  return { lead: `${count} ${count === 1 ? 'draft' : 'drafts'} in this flow.`, rest: 'Only you can see them. Publishing makes every draft a Backlog ticket.' };
}

/** The chip on a Not-taken ticket: plain for pass 1, "(pass n)" from pass 2 (PS-5). */
export function notTakenChip(pass: number): string {
  return pass >= 2 ? `Not taken (pass ${pass})` : 'Not taken';
}

/** "Not taken, pass 1, via GN-151 Client decides (chose Yes)". A Decision the viewer cannot see is not named. */
export function notTakenTooltip(node: FlowNodeRead, byId: ReadonlyMap<string, FlowNodeRead>): string {
  const resolution = node.resolution;
  if (resolution === null) return '';
  const decision = resolution.decisionTicketId === null ? undefined : byId.get(resolution.decisionTicketId);
  const via = decision === undefined ? '' : `, via ${nodeLabel(decision)} ${decision.title}`;
  return `Not taken, pass ${resolution.pass}${via} (chose ${resolution.outcome})`;
}

/**
 * An edge's tooltip (WG-8): a loop says where it goes and what choosing it does; an edge a Decision did not choose says
 * `not chosen`; an edge earlier passes took says which. `null` when there is nothing to say.
 */
export function edgeTooltip(edge: FlowEdgeRead, byId: ReadonlyMap<string, FlowNodeRead>): string | null {
  const facts: string[] = [];
  if (edge.chosen === false) facts.push('not chosen');
  if (edge.takenPasses.length === 1) facts.push(`pass ${edge.takenPasses[0]}`);
  else if (edge.takenPasses.length > 1) facts.push(`passes ${edge.takenPasses.join(', ')}`);
  let base = '';
  if (edge.loop) {
    const target = byId.get(edge.to);
    const name = target === undefined ? 'an earlier step' : nodeLabel(target);
    base = `Loops back to ${name}. Choosing it reopens ${name} and puts the steps after it back in Backlog.`;
  }
  if (base === '') return facts.length === 0 ? null : facts.join(', ');
  return facts.length === 0 ? base : `${base} (${facts.join(', ')})`;
}

function joinAnd(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** "after GN-144 (Yes)": the tickets that lead here by a forward edge, in flow order. A loop's back edge is not "after". */
export function afterClause(read: FlowRead, node: FlowNodeRead): string {
  const byId = new Map(read.nodes.map((n) => [n.id, n] as const));
  const rank = new Map(read.order.map((id, i) => [id, i] as const));
  const sources = read.edges
    .filter((e) => e.kind === 'leads_to' && e.to === node.id && !e.loop && byId.has(e.from))
    .sort((a, b) => (rank.get(a.from) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.from) ?? Number.MAX_SAFE_INTEGER));
  if (sources.length === 0) return '';
  return `after ${joinAnd(sources.map((e) => `${nodeLabel(byId.get(e.from)!)}${e.label === null ? '' : ` (${e.label})`}`))}`;
}

export type ListRow = { id: string; text: string };

/**
 * The accessible list (WG-4, WG-7): one row per ticket in flow order, "GN-147 Pitch is approved, after GN-144 (Yes)", with
 * ". Notes: Pitch brief, Client call" when the viewer can see notes on it. It is the keyboard and screen-reader path, so it lists
 * the notes whether or not the canvas shows them.
 */
export function listRows(read: FlowRead): ListRow[] {
  const byId = new Map(read.nodes.map((n) => [n.id, n] as const));
  const ordered = read.order.map((id) => byId.get(id)).filter((n): n is FlowNodeRead => n !== undefined);
  const missing = read.nodes.filter((n) => !read.order.includes(n.id));
  return [...ordered, ...missing].map((node) => {
    const after = afterClause(read, node);
    const notes = node.notes.length === 0 ? '' : `. Notes: ${node.notes.map((n) => n.title).join(', ')}`;
    return { id: node.id, text: `${nodeLabel(node)} ${node.title}${after === '' ? '' : `, ${after}`}${notes}` };
  });
}
