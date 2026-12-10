import type { FlowLayout } from '../types.js';

export type LayoutDiff = {
  /** Nodes present in both whose position changed by more than `tolerance` px. They glide (240 ms, spec §9.3); the rest stay. */
  moved: { id: string; from: { x: number; y: number }; to: { x: number; y: number } }[];
  added: string[];
  removed: string[];
  /** Share of the nodes present in BOTH layouts that did not move: the §13 stability figure. 1 when none are shared. */
  stable: number;
};

export function diffLayouts(prev: FlowLayout, next: FlowLayout, tolerance = 1): LayoutDiff {
  const before = new Map(prev.nodes.map((n) => [n.id, n]));
  const after = new Map(next.nodes.map((n) => [n.id, n]));
  const moved: LayoutDiff['moved'] = [];
  let shared = 0;
  for (const [id, to] of after) {
    const from = before.get(id);
    if (from === undefined) continue;
    shared += 1;
    if (Math.abs(from.x - to.x) > tolerance || Math.abs(from.y - to.y) > tolerance) moved.push({ id, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } });
  }
  return {
    moved,
    added: [...after.keys()].filter((id) => !before.has(id)),
    removed: [...before.keys()].filter((id) => !after.has(id)),
    stable: shared === 0 ? 1 : (shared - moved.length) / shared,
  };
}
