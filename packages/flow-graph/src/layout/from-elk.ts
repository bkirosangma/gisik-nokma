import { boxSize, type FlowLayout, type LayoutInput, type Point, type Rect, type RoutedEdge } from '../types.js';
import type { ElkGraph } from './graph-input.js';

/** ELK computes in floating point (267.33333333333314 against 267.33333333333303 for one horizontal run); a hundredth of a pixel is below anything drawn. */
const tidy = (v: number): number => Math.round(v * 100) / 100;
const tidyPoint = (p: Point): Point => ({ x: tidy(p.x), y: tidy(p.y) });

const same = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

/** Drops repeated points and the middle of three collinear ones, so a route is the fewest segments that draw it. */
export function simplify(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last !== undefined && same(last, p)) continue;
    out.push(p);
    while (out.length >= 3) {
      const [a, b, c] = out.slice(-3) as [Point, Point, Point];
      const flat = (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y);
      if (!flat) break;
      out.splice(out.length - 2, 1);
    }
  }
  return out;
}

/**
 * ELK places a label BESIDE its edge. The pills in the mockup sit ON the line, so the label is centred on the segment nearest to
 * where ELK put it, clamped to that segment so it never hangs off a corner.
 */
export function snapLabel(label: Rect, points: readonly Point[]): Rect {
  const cx = label.x + label.width / 2;
  const cy = label.y + label.height / 2;
  let best: { distance: number; a: Point; b: Point } | null = null;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const px = Math.min(Math.max(cx, Math.min(a.x, b.x)), Math.max(a.x, b.x));
    const py = Math.min(Math.max(cy, Math.min(a.y, b.y)), Math.max(a.y, b.y));
    const distance = Math.hypot(cx - px, cy - py);
    if (best === null || distance < best.distance) best = { distance, a, b };
  }
  if (best === null) return label;
  const { a, b } = best;
  let x: number;
  let y: number;
  if (a.y === b.y) {
    y = a.y;
    x = Math.min(Math.max(cx, Math.min(a.x, b.x) + label.width / 2), Math.max(a.x, b.x) - label.width / 2);
    if (Math.abs(a.x - b.x) < label.width) x = (a.x + b.x) / 2;
  } else if (a.x === b.x) {
    x = a.x;
    y = Math.min(Math.max(cy, Math.min(a.y, b.y) + label.height / 2), Math.max(a.y, b.y) - label.height / 2);
    if (Math.abs(a.y - b.y) < label.height) y = (a.y + b.y) / 2;
  } else {
    x = (a.x + b.x) / 2;
    y = (a.y + b.y) / 2;
  }
  return { x: x - label.width / 2, y: y - label.height / 2, width: label.width, height: label.height };
}

export function fromElkGraph(result: ElkGraph, input: LayoutInput): FlowLayout {
  const placed = new Map(result.children.map((c) => [c.id, c]));
  const nodes = input.nodes.map((n) => {
    const c = placed.get(n.id);
    return { id: n.id, x: tidy(c?.x ?? 0), y: tidy(c?.y ?? 0), ...boxSize(n, input.orientation) };
  });
  const edges: RoutedEdge[] = result.edges.map((e) => {
    const section = e.sections?.[0];
    const points = section === undefined ? [] : simplify([section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(tidyPoint));
    const raw = e.labels?.[0];
    const label =
      raw === undefined || raw.x === undefined || raw.y === undefined || points.length < 2
        ? null
        : snapLabel({ x: raw.x, y: raw.y, width: raw.width, height: raw.height }, points);
    return { id: e.id, points, label };
  });
  return { width: tidy(result.width ?? 0), height: tidy(result.height ?? 0), orientation: input.orientation, nodes, edges };
}
