import type { FlowNodeRead, FlowRead } from '@gisik-nokma/domain';

export type ReadChange = { added: string[]; removed: string[]; changed: string[] };

/** What a person watching would call "this ticket changed": the fields the card shows, and a Decision's outcome and passes. */
function cardOf(n: FlowNodeRead): string {
  return JSON.stringify([n.state.id, n.title, n.key, n.draft, n.assigneeId, n.waitForAll, n.round, n.outcome, n.passes.length, n.resolution]);
}

/**
 * WG-5: between two reads of the same flow, which tickets are new, gone, or changed. The panel highlights `added` and `changed`
 * for a moment and lets the layout pipeline decide how the scene moves. A different flow (another `flowId`) is not a change but a
 * new picture: every id is `added`, nothing is `changed`, and `null` before it is the first draw (nothing to highlight).
 */
export function diffReads(prev: FlowRead | null, next: FlowRead): ReadChange {
  if (prev === null || prev.flowId !== next.flowId) return { added: prev === null ? [] : next.nodes.map((n) => n.id), removed: [], changed: [] };
  const before = new Map(prev.nodes.map((n) => [n.id, cardOf(n)] as const));
  const after = new Map(next.nodes.map((n) => [n.id, cardOf(n)] as const));
  return {
    added: [...after.keys()].filter((id) => !before.has(id)),
    removed: [...before.keys()].filter((id) => !after.has(id)),
    changed: [...after].filter(([id, card]) => before.has(id) && before.get(id) !== card).map(([id]) => id),
  };
}

/** The ids to ring after a live update. */
export const highlightIds = (change: ReadChange): string[] => [...change.added, ...change.changed];
