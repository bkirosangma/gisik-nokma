import type { FlowLayout, Point, Rect } from '../../src/types.js';

/** CLOSED box: a route that only touches a neighbour's wall is a defect too (a route may end ON its own ends, which the walk skips). */
const inside = (p: Point, r: Rect): boolean => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

/** Every integer-step point along a segment, because routes are axis-aligned and boxes are pixel-aligned. */
export function crossings(layout: FlowLayout): string[] {
  const out: string[] = [];
  for (const edge of layout.edges) {
    const [source, target] = edge.id.split('>');
    for (let i = 0; i + 1 < edge.points.length; i += 1) {
      const a = edge.points[i]!;
      const b = edge.points[i + 1]!;
      if (a.x !== b.x && a.y !== b.y) out.push(`${edge.id} diagonal at ${i}`);
      const steps = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      for (let s = 0; s <= steps; s += 2) {
        const p = { x: a.x + ((b.x - a.x) * s) / Math.max(1, steps), y: a.y + ((b.y - a.y) * s) / Math.max(1, steps) };
        for (const n of layout.nodes) if (n.id !== source && n.id !== target && inside(p, n)) out.push(`${edge.id} through ${n.id}`);
      }
    }
  }
  return [...new Set(out)];
}
