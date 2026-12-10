import type { FlowLayout, PlacedNode, Point, Rect, RoutedEdge } from '../types.js';
import { snapLabel } from './from-elk.js';
import { GAP } from './graph-input.js';

/** Only a flow of more than this many nodes is folded; a short one is a single strip (spec §9.3). */
export const FOLD_MIN_NODES = 8;
/** The folded sheet's width over its height. The mockup's two bands at 13 nodes measure about 1.7. */
export const FOLD_ASPECT = 1.7;
/** The empty strip between two bands; the lanes that edges cross bands by run in it, 8 px apart. */
export const BAND_GAP = 96;
export const LANE_STEP = 8;
const HIGHWAY_X = 8;
const HIGHWAY_STEP = 4;

type Band = { index: number; nodes: PlacedNode[]; dx: number; dy: number; top: number; bottom: number; left: number; right: number };

/** Free x-ranges of the strip: the gaps between layers, where a cut can fall without splitting a node. */
function cutCandidates(layout: FlowLayout): number[] {
  const spans = layout.nodes.map((n) => [n.x, n.x + n.width] as const).sort((a, b) => a[0] - b[0]);
  const cuts: number[] = [];
  let reach = spans[0]?.[1] ?? 0;
  for (const [from, to] of spans) {
    if (from - reach >= GAP.layer / 2) cuts.push((reach + from) / 2);
    reach = Math.max(reach, to);
  }
  return cuts;
}

const aspectOf = (width: number, height: number): number => width / Math.max(1, height);

/**
 * Folds a left-to-right strip into bands stacked top to bottom, like a line of text wrapped. ELK's own MULTI_EDGE wrapping
 * would do this but drew a diagonal or no route for most edges that cross between bands (measured, 15 random flows per size: no
 * wrapped layout of 20 or more nodes had every route axis-aligned; plan T1), so the strip is laid out plain and folded here.
 *
 * An edge inside one band keeps ELK's route, shifted. An edge between bands leaves its source into the free column right of it,
 * drops to a lane in the gap between bands, runs to the left margin ("highway", x under the padding, so no node is ever there),
 * travels to the lane above the target's band and enters the target from its left. Lanes are 8 px apart per crossing edge.
 */
export function foldBands(layout: FlowLayout, idsInOrder: readonly string[]): FlowLayout {
  if (layout.orientation !== 'landscape' || layout.nodes.length <= FOLD_MIN_NODES) return layout;
  const candidates = cutCandidates(layout);
  const stripTop = Math.min(...layout.nodes.map((n) => n.y));
  const stripBottom = Math.max(...layout.nodes.map((n) => n.y + n.height));
  const stripLeft = Math.min(...layout.nodes.map((n) => n.x));
  const stripRight = Math.max(...layout.nodes.map((n) => n.x + n.width));
  const bandHeight = stripBottom - stripTop;
  const strip = stripRight - stripLeft;
  let bestK = 1;
  let bestScore = Infinity;
  for (let k = 1; k <= candidates.length + 1; k += 1) {
    const width = strip / k + 2 * GAP.padding;
    const height = k * bandHeight + (k - 1) * BAND_GAP + 2 * GAP.padding;
    const score = Math.abs(Math.log(aspectOf(width, height) / FOLD_ASPECT));
    if (score < bestScore - 1e-9) {
      bestScore = score;
      bestK = k;
    }
  }
  if (bestK === 1) return layout;

  const cuts: number[] = [];
  for (let j = 1; j < bestK; j += 1) {
    const wanted = stripLeft + (strip * j) / bestK;
    const taken = candidates.filter((c) => !cuts.includes(c));
    const nearest = taken.reduce((a, b) => (Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a), taken[0]!);
    cuts.push(nearest);
  }
  cuts.sort((a, b) => a - b);
  const bandOf = (x: number): number => cuts.filter((c) => c <= x).length;

  const nodeBand = new Map(layout.nodes.map((n) => [n.id, bandOf(n.x + n.width / 2)]));
  const sameBand = (e: RoutedEdge, source: string, target: string): boolean => nodeBand.get(source) === nodeBand.get(target) && e.points.every((p) => bandOf(p.x) === nodeBand.get(source));
  const ends = (e: RoutedEdge): [string, string] => {
    const [source, target] = e.id.split('>') as [string, string];
    return [source, target];
  };

  // Band extents: nodes plus the routes that stay inside the band.
  const bands: Band[] = Array.from({ length: bestK }, (_, index) => ({ index, nodes: [], dx: 0, dy: 0, top: Infinity, bottom: -Infinity, left: Infinity, right: -Infinity }));
  const grow = (band: Band, r: Rect): void => {
    band.top = Math.min(band.top, r.y);
    band.bottom = Math.max(band.bottom, r.y + r.height);
    band.left = Math.min(band.left, r.x);
    band.right = Math.max(band.right, r.x + r.width);
  };
  for (const n of layout.nodes) {
    const band = bands[nodeBand.get(n.id)!]!;
    band.nodes.push(n);
    grow(band, n);
  }
  for (const e of layout.edges) {
    const [s, t] = ends(e);
    if (!sameBand(e, s, t)) continue;
    const band = bands[nodeBand.get(s)!]!;
    for (const p of e.points) grow(band, { x: p.x, y: p.y, width: 0, height: 0 });
    if (e.label !== null) grow(band, e.label);
  }
  let cursor = GAP.padding;
  for (const band of bands) {
    if (band.nodes.length === 0) {
      band.top = band.bottom = band.left = band.right = 0;
    }
    band.dx = GAP.padding - Math.min(band.left, ...band.nodes.map((n) => n.x));
    band.dy = cursor - band.top;
    cursor += band.bottom - band.top + BAND_GAP;
  }
  const shiftPoint = (p: Point, band: Band): Point => ({ x: p.x + band.dx, y: p.y + band.dy });
  const nodes: PlacedNode[] = layout.nodes.map((n) => {
    const band = bands[nodeBand.get(n.id)!]!;
    return { ...n, x: n.x + band.dx, y: n.y + band.dy };
  });
  const placed = new Map(nodes.map((n) => [n.id, n]));

  /** The x-extent of a node's LAYER: every node of its band whose columns overlap it, because a Decision (176) is wider than a ticket (140) beside it. */
  const layerSpan = (node: PlacedNode, band: number): { left: number; right: number } => {
    let left = node.x;
    let right = node.x + node.width;
    for (const n of nodes) if (nodeBand.get(n.id) === band && n.x < node.x + node.width && n.x + n.width > node.x) { left = Math.min(left, n.x); right = Math.max(right, n.x + n.width); }
    return { left, right };
  };

  // Crossing edges, in the caller's flow order, so lanes are assigned the same way every time.
  const order = new Map(idsInOrder.map((id, i) => [id, i]));
  const crossing = layout.edges
    .filter((e) => !sameBand(e, ends(e)[0], ends(e)[1]))
    .sort((a, b) => (order.get(ends(a)[0]) ?? 0) - (order.get(ends(b)[0]) ?? 0) || (order.get(ends(a)[1]) ?? 0) - (order.get(ends(b)[1]) ?? 0));
  const gapTop = (b: number): number => (bands[b]!.bottom + bands[b]!.dy) + 16; // lane origin in the gap BELOW band b
  const routed = new Map<string, RoutedEdge>();
  const lanes = new Map<number, number>();
  const lane = (gap: number): number => {
    const n = lanes.get(gap) ?? 0;
    lanes.set(gap, n + 1);
    return gapTop(gap) + (n % 8) * LANE_STEP;
  };
  let highway = 0;
  for (const e of crossing) {
    const [s, t] = ends(e);
    const from = placed.get(s)!;
    const to = placed.get(t)!;
    const sb = nodeBand.get(s)!;
    const tb = nodeBand.get(t)!;
    const first = shiftPoint(e.points[0]!, bands[sb]!);
    const last = shiftPoint(e.points[e.points.length - 1]!, bands[tb]!);
    const down = tb > sb;
    const dropX = layerSpan(from, sb).right + 24;
    const enterX = layerSpan(to, tb).left - 24;
    const outLane = down ? lane(sb) : lane(sb - 1);
    const inLane = down ? lane(tb - 1) : lane(tb);
    const wayX = HIGHWAY_X + (highway % 5) * HIGHWAY_STEP;
    highway += 1;
    const raw: Point[] = [first, { x: dropX, y: first.y }, { x: dropX, y: outLane }, { x: wayX, y: outLane }, { x: wayX, y: inLane }, { x: enterX, y: inLane }, { x: enterX, y: last.y }, last];
    const points = raw.filter((p, i) => i === 0 || p.x !== raw[i - 1]!.x || p.y !== raw[i - 1]!.y);
    let label: Rect | null = null;
    if (e.label !== null) {
      // Centre the pill on the longest horizontal run, where it reads best.
      let best = 0;
      for (let i = 0; i + 1 < points.length; i += 1) if (Math.abs(points[i]!.x - points[i + 1]!.x) > Math.abs(points[best]!.x - points[best + 1]!.x)) best = i;
      const a = points[best]!;
      const b = points[best + 1]!;
      label = snapLabel({ x: (a.x + b.x) / 2 - e.label.width / 2, y: (a.y + b.y) / 2 - e.label.height / 2, width: e.label.width, height: e.label.height }, points);
    }
    routed.set(e.id, { id: e.id, points, label });
  }
  const edges: RoutedEdge[] = layout.edges.map((e) => {
    const done = routed.get(e.id);
    if (done !== undefined) return done;
    const band = bands[nodeBand.get(ends(e)[0])!]!;
    return { id: e.id, points: e.points.map((p) => shiftPoint(p, band)), label: e.label === null ? null : { ...e.label, x: e.label.x + band.dx, y: e.label.y + band.dy } };
  });
  const width = Math.max(...nodes.map((n) => n.x + n.width), ...edges.flatMap((e) => e.points.map((p) => p.x))) + GAP.padding;
  const height = Math.max(...nodes.map((n) => n.y + n.height), ...edges.flatMap((e) => e.points.map((p) => p.y))) + GAP.padding;
  return { ...layout, width, height, nodes, edges };
}
