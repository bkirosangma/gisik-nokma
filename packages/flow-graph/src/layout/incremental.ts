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
    const spot = positionLeaf(source, side, leaf, placed, landscape);
    placed.push(spot);
    routes.push(routeLeaf(source, side, spot, edge.id, edge.label, landscape, options));
  }
  return { ...prev, width: Math.max(prev.width, ...placed.map((n) => n.x + n.width + GAP.padding)), height: Math.max(prev.height, ...placed.map((n) => n.y + n.height + GAP.padding)), nodes: placed, edges: routes };
}

function positionLeaf(source: PlacedNode, side: Side, leaf: LayoutNode, placed: readonly PlacedNode[], landscape: boolean): PlacedNode {
  let x: number;
  let y: number;
  if (landscape) {
    x = source.x + source.width + GAP.layer;
    y = side === 'N' ? source.y - GAP.node - leaf.height : side === 'S' ? source.y + source.height + GAP.node : source.y + (source.height - leaf.height) / 2;
  } else {
    y = source.y + source.height + GAP.layer;
    x = side === 'W' ? source.x - GAP.node - leaf.width : side === 'E' ? source.x + source.width + GAP.node : source.x + (source.width - leaf.width) / 2;
  }
  // Slide along the cross axis, away from the source, until the box touches nothing.
  const step = landscape ? (side === 'N' ? -1 : 1) : side === 'W' ? -1 : 1;
  for (let guard = 0; guard < 200; guard += 1) {
    const box: Rect = { x, y, width: leaf.width, height: leaf.height };
    const hit = placed.find((n) => overlaps(box, n, GAP.node / 2));
    if (hit === undefined) break;
    if (landscape) y = step < 0 ? hit.y - GAP.node - leaf.height : hit.y + hit.height + GAP.node;
    else x = step < 0 ? hit.x - GAP.node - leaf.width : hit.x + hit.width + GAP.node;
  }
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
