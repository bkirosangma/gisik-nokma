import type { FlowLayout, LayoutInput, LayoutNode, LayoutOptions, PlacedNode, Point, Rect, RoutedEdge } from '../types.js';
import { GAP } from './graph-input.js';
import { snapLabel } from './from-elk.js';

/** Which side of its box a routed edge leaves from. */
type Side = 'E' | 'N' | 'S' | 'W';
const LANDSCAPE_OUT: readonly Side[] = ['E', 'N', 'S'];
const PORTRAIT_OUT: readonly Side[] = ['S', 'W', 'E'];

const overlaps = (a: Rect, b: Rect, gap: number): boolean =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

function sideOf(node: Rect, start: Point): Side {
  if (start.x >= node.x + node.width) return 'E';
  if (start.x <= node.x) return 'W';
  return start.y <= node.y ? 'N' : 'S';
}

function anchor(node: Rect, side: Side): Point {
  switch (side) {
    case 'E': return { x: node.x + node.width, y: node.y + node.height / 2 };
    case 'W': return { x: node.x, y: node.y + node.height / 2 };
    case 'N': return { x: node.x + node.width / 2, y: node.y };
    case 'S': return { x: node.x + node.width / 2, y: node.y + node.height };
  }
}

/**
 * Adding ONE leaf must not move the rest of the flow (spec §9.3, §13: at least 90% of nodes within 1 px). ELK alone cannot
 * promise that: measured on the mockup's thirteen nodes, a new leaf after `142` re-laid out every node (`T1`, case 29.232).
 * So when the only change since `prev` is new tickets that something existing leads to, and nothing else changed, they are PLACED
 * beside their source and every other node keeps its pixels. Anything else returns `null` and the caller runs ELK and glides.
 *
 * The next full layout (a reopened view) recomputes everything, since positions are never saved (spec §9.3).
 */
export function placeLeaves(prev: FlowLayout, input: LayoutInput, options: LayoutOptions): FlowLayout | null {
  if (prev.orientation !== input.orientation) return null;
  const known = new Map(prev.nodes.map((n) => [n.id, n]));
  const added = input.nodes.filter((n) => !known.has(n.id));
  if (added.length === 0 || input.nodes.length - added.length !== prev.nodes.length) return null;
  const prevEdges = new Map(prev.edges.map((e) => [e.id, e]));
  const addedEdges = input.edges.filter((e) => !prevEdges.has(e.id));
  if (input.edges.length - addedEdges.length !== prev.edges.length) return null;
  const addedIds = new Set(added.map((n) => n.id));
  // Each new ticket has exactly one incoming new edge, from a node that was already there, and leads nowhere yet.
  for (const node of added) {
    const incoming = addedEdges.filter((e) => e.target === node.id);
    if (incoming.length !== 1 || !known.has(incoming[0]!.source)) return null;
  }
  if (addedEdges.some((e) => addedIds.has(e.source) || !addedIds.has(e.target))) return null;

  const landscape = input.orientation === 'landscape';
  const placed: PlacedNode[] = [...prev.nodes];
  const routes: RoutedEdge[] = [...prev.edges];
  const used = new Map<string, Set<Side>>();
  const sizeOf = new Map(input.nodes.map((n) => [n.id, n]));
  /** The drawn shape: a placed box may be taller or wider than it by its reserved note space. */
  const shapeOf = (box: PlacedNode): PlacedNode => {
    const spec = sizeOf.get(box.id);
    return spec === undefined ? box : { ...box, width: spec.width, height: spec.height };
  };
  const sidesUsed = (id: string): Set<Side> => {
    let set = used.get(id);
    if (set === undefined) {
      const node = shapeOf(known.get(id)!);
      set = new Set(prev.edges.filter((e) => e.id.startsWith(`${id}>`) && e.points[0] !== undefined).map((e) => sideOf(node, e.points[0]!)));
      used.set(id, set);
    }
    return set;
  };

  for (const edge of addedEdges) {
    const leaf = added.find((n) => n.id === edge.target)!;
    const box = placed.find((n) => n.id === edge.source)!;
    const source = shapeOf(box);
    const order = landscape ? LANDSCAPE_OUT : PORTRAIT_OUT;
    const taken = sidesUsed(source.id);
    const sourceNode = input.nodes.find((n) => n.id === source.id)!;
    // Only a Decision has several sides to leave from; any other node leaves by the flow's own direction.
    const side: Side = sourceNode.shape === 'decision' ? (order.find((s) => !taken.has(s)) ?? order[0]!) : order[0]!;
    taken.add(side);
    const spot = positionLeaf(source, side, leaf, placed, routes, edge.id, landscape);
    placed.push(spot);
    routes.push(routeLeaf(source, side, spot, edge.id, edge.label, landscape, options));
  }
  return { ...prev, width: Math.max(prev.width, ...placed.map((n) => n.x + n.width + GAP.padding)), height: Math.max(prev.height, ...placed.map((n) => n.y + n.height + GAP.padding)), nodes: placed, edges: routes };
}

/** Each segment of a route as a thin rect, so a box can be tested against a line. */
function segmentRects(points: readonly Point[]): Rect[] {
  const out: Rect[] = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    out.push({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });
  }
  return out;
}

const touches = (a: Rect, b: Rect): boolean => a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;

/**
 * The leaf's box must touch no node and no EXISTING route (a leaf sitting on someone else's edge reads as that edge ending in
 * it), and its OWN route must pass through no node but its two ends. Returns what is in the way, or undefined when the spot is clean.
 */
function blockerOf(box: Rect, source: PlacedNode, side: Side, leafId: string, edgeId: string, placed: readonly PlacedNode[], routes: readonly RoutedEdge[], landscape: boolean): Rect | undefined {
  const node = placed.find((n) => overlaps(box, n, GAP.node / 2));
  if (node !== undefined) return node;
  for (const r of routes) for (const seg of segmentRects(r.points)) if (overlaps(box, seg, 4)) return seg;
  const own = routeLeaf(source, side, { ...box, id: leafId } as Rect, edgeId, null, landscape, { labelSize: () => ({ width: 0, height: 0 }) });
  for (const seg of segmentRects(own.points)) for (const n of placed) if (n.id !== source.id && touches(seg, n)) return n;
  return undefined;
}

function positionLeaf(source: PlacedNode, side: Side, leaf: LayoutNode, placed: readonly PlacedNode[], routes: readonly RoutedEdge[], edgeId: string, landscape: boolean): PlacedNode {
  let x: number;
  let y: number;
  if (landscape) {
    x = source.x + source.width + GAP.layer;
    y = side === 'N' ? source.y - GAP.node - leaf.height : side === 'S' ? source.y + source.height + GAP.node : source.y + (source.height - leaf.height) / 2;
  } else {
    y = source.y + source.height + GAP.layer;
    x = side === 'W' ? source.x - GAP.node - leaf.width : side === 'E' ? source.x + source.width + GAP.node : source.x + (source.width - leaf.width) / 2;
  }
  // Try the cross axis away from the source first, then back toward it, then one layer further along the flow, until nothing is in the way.
  const step = landscape ? (side === 'N' ? -1 : 1) : side === 'W' ? -1 : 1;
  const pitch = (landscape ? leaf.height : leaf.width) + GAP.node;
  const along = (landscape ? leaf.width : leaf.height) + GAP.layer;
  const baseX = x;
  const baseY = y;
  for (let column = 0; column < 4; column += 1) {
    for (let k = 0; k < 80; k += 1) {
      for (const sign of k === 0 ? [0] : [step, -step]) {
        x = baseX + (landscape ? column * along : sign * k * pitch);
        y = baseY + (landscape ? sign * k * pitch : column * along);
        if (blockerOf({ x, y, width: leaf.width, height: leaf.height }, source, side, leaf.id, edgeId, placed, routes, landscape) === undefined) return { id: leaf.id, x, y, width: leaf.width, height: leaf.height };
      }
    }
  }
  x = baseX;
  y = baseY;
  return { id: leaf.id, x, y, width: leaf.width, height: leaf.height };
}

function routeLeaf(source: Rect, side: Side, leaf: Rect, id: string, label: string | null, landscape: boolean, options: LayoutOptions): RoutedEdge {
  const start = anchor(source, side);
  const end = landscape ? { x: leaf.x, y: leaf.y + leaf.height / 2 } : { x: leaf.x + leaf.width / 2, y: leaf.y };
  // Leaving along the flow (east in landscape, south in portrait) bends twice; leaving by a side bends once.
  const along = landscape ? side === 'E' : side === 'S';
  let points: Point[];
  if (along) {
    points = landscape
      ? [start, { x: (start.x + end.x) / 2, y: start.y }, { x: (start.x + end.x) / 2, y: end.y }, end]
      : [start, { x: start.x, y: (start.y + end.y) / 2 }, { x: end.x, y: (start.y + end.y) / 2 }, end];
  } else {
    points = landscape ? [start, { x: start.x, y: end.y }, end] : [start, { x: end.x, y: start.y }, end];
  }
  const clean = points.filter((p, i) => i === 0 || p.x !== points[i - 1]!.x || p.y !== points[i - 1]!.y);
  const size = label === null ? null : options.labelSize(label);
  const mid = clean[Math.floor(clean.length / 2)] ?? start;
  const raw: Rect | null = size === null ? null : { x: mid.x - size.width / 2, y: mid.y - size.height / 2, ...size };
  return { id, points: clean, label: raw === null ? null : snapLabel(raw, clean) };
}
