import type { Point, Rect } from '../types.js';

/** A polyline as an SVG path with each corner rounded by at most `radius` px (never more than half of either neighbouring segment). */
export function roundedPath(points: readonly Point[], radius = 6): string {
  if (points.length === 0) return '';
  const first = points[0]!;
  let d = `M${first.x} ${first.y}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]!;
    const here = points[i]!;
    const next = points[i + 1];
    if (next === undefined) {
      d += ` L${here.x} ${here.y}`;
      break;
    }
    const inLen = Math.hypot(here.x - prev.x, here.y - prev.y);
    const outLen = Math.hypot(next.x - here.x, next.y - here.y);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    if (r <= 0) {
      d += ` L${here.x} ${here.y}`;
      continue;
    }
    const a = { x: here.x - ((here.x - prev.x) / inLen) * r, y: here.y - ((here.y - prev.y) / inLen) * r };
    const b = { x: here.x + ((next.x - here.x) / outLen) * r, y: here.y + ((next.y - here.y) / outLen) * r };
    d += ` L${a.x} ${a.y} Q${here.x} ${here.y} ${b.x} ${b.y}`;
  }
  return d;
}

type Side = 'N' | 'E' | 'S' | 'W';

function anchor(r: Rect, side: Side): Point {
  switch (side) {
    case 'N': return { x: r.x + r.width / 2, y: r.y };
    case 'S': return { x: r.x + r.width / 2, y: r.y + r.height };
    case 'E': return { x: r.x + r.width, y: r.y + r.height / 2 };
    case 'W': return { x: r.x, y: r.y + r.height / 2 };
  }
}

/**
 * A `blocks` link is drawn after the layout, not laid out (it never extends a flow, FL-1): an orthogonal elbow from the facing sides
 * of the two shapes. It may cross a third box; it is the faint dashed line, and a crossing there is the lesser evil against a
 * layout that a second kind of edge would re-rank.
 */
export function routeBetween(from: Rect, to: Rect): Point[] {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2);
  const dy = to.y + to.height / 2 - (from.y + from.height / 2);
  const horizontal = Math.abs(dx) * from.height >= Math.abs(dy) * from.width;
  const a = anchor(from, horizontal ? (dx >= 0 ? 'E' : 'W') : dy >= 0 ? 'S' : 'N');
  const b = anchor(to, horizontal ? (dx >= 0 ? 'W' : 'E') : dy >= 0 ? 'N' : 'S');
  const raw: Point[] = horizontal
    ? [a, { x: (a.x + b.x) / 2, y: a.y }, { x: (a.x + b.x) / 2, y: b.y }, b]
    : [a, { x: a.x, y: (a.y + b.y) / 2 }, { x: b.x, y: (a.y + b.y) / 2 }, b];
  return raw.filter((p, i) => i === 0 || p.x !== raw[i - 1]!.x || p.y !== raw[i - 1]!.y);
}

export const unionRect = (rects: readonly Rect[]): Rect => {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, width: Math.max(...rects.map((r) => r.x + r.width)) - x, height: Math.max(...rects.map((r) => r.y + r.height)) - y };
};
