import { decisionBlock, ticketBlock, type TextMeasure, type TicketBlock } from '../layout/measure.js';
import { GAP } from '../layout/graph-input.js';
import type { FlowLayout, LayoutEdge, LayoutInput, LayoutNode, LayoutOptions, Rect } from '../types.js';
import { roundedPath, routeBetween } from './geometry.js';
import type { DrawnEdge, DrawnNode, DrawnPill, Scene, SceneEdge, SceneInput, SceneNode } from './types.js';

export type SceneContext = { measure: TextMeasure; labelSize: LayoutOptions['labelSize'] };

export const PILL = { width: 40, height: 22 } as const;

/** What the edge's pill says: its label, then the passes that took a loop ("Needs rework ↺ 2"; the count is absent at 0, WG-8). */
export function edgeLabelText(edge: SceneEdge): string | null {
  if (edge.label === null) return null;
  return edge.loop && edge.taken > 0 ? `${edge.label} ↺ ${edge.taken}` : edge.label;
}

function blockOf(node: SceneNode, phone: boolean, measure: TextMeasure): TicketBlock {
  return node.shape === 'decision' ? decisionBlock(node.title, measure) : ticketBlock(node.title, phone, measure);
}

/** The layout's input: measured sizes (never a constant, WG-9) and ONLY the `leads_to` edges. Note stacks are reserved from T9 on. */
export function layoutInputOf(input: SceneInput, ctx: SceneContext): LayoutInput {
  const nodes: LayoutNode[] = input.nodes.map((node) => {
    const block = blockOf(node, input.phone, ctx.measure);
    return { id: node.id, shape: node.shape, width: block.width, height: block.height };
  });
  const edges: LayoutEdge[] = input.edges
    .filter((e) => e.kind === 'leads_to')
    .map((e) => ({ id: e.id, source: e.source, target: e.target, label: edgeLabelText(e), loop: e.loop }));
  return { nodes, edges, orientation: input.orientation };
}

function pillRects(rect: Rect): { start: Rect; end: Rect } {
  return {
    start: { x: rect.x - 6, y: rect.y - PILL.height / 2, ...PILL },
    end: { x: rect.x + rect.width - PILL.width + 6, y: rect.y - PILL.height / 2, ...PILL },
  };
}

export function buildScene(input: SceneInput, layout: FlowLayout, ctx: SceneContext): Scene {
  const placed = new Map(layout.nodes.map((n) => [n.id, n]));
  const nodes: DrawnNode[] = [];
  const pills: DrawnPill[] = [];

  for (const node of input.nodes) {
    const box = placed.get(node.id);
    if (box === undefined) continue;
    const block = blockOf(node, input.phone, ctx.measure);
    const rect: Rect = { x: box.x, y: box.y, width: block.width, height: block.height };
    nodes.push({ node, rect, lines: block.lines, box });
    const { start, end } = pillRects(rect);
    if (node.start) pills.push({ kind: 'start', nodeId: node.id, rect: start });
    if (node.end) pills.push({ kind: 'end', nodeId: node.id, rect: end });
  }

  const shapes = new Map(nodes.map((n) => [n.node.id, n.rect]));
  const taken = new Set(input.nodes.filter((n) => n.notTaken !== null).map((n) => n.id));
  const routed = new Map(layout.edges.map((e) => [e.id, e]));
  const edges: DrawnEdge[] = [];
  for (const edge of input.edges) {
    const muted = taken.has(edge.source) || taken.has(edge.target);
    const text = edgeLabelText(edge);
    if (edge.kind === 'leads_to') {
      const route = routed.get(edge.id);
      if (route === undefined || route.points.length < 2) continue;
      edges.push({ edge, points: route.points, path: roundedPath(route.points), muted, label: text === null || route.label === null ? null : { text, rect: route.label } });
    } else {
      const a = shapes.get(edge.source);
      const b = shapes.get(edge.target);
      if (a === undefined || b === undefined) continue;
      const points = routeBetween(a, b);
      const mid = points[Math.floor(points.length / 2)] ?? points[0]!;
      const size = ctx.labelSize('blocks');
      edges.push({ edge, points, path: roundedPath(points), muted, label: { text: 'blocks', rect: { x: mid.x - size.width / 2, y: mid.y - size.height / 2, ...size } } });
    }
  }

  const all: Rect[] = [...nodes.map((n) => n.box), ...pills.map((p) => p.rect)];
  const width = Math.max(layout.width, ...all.map((r) => r.x + r.width + GAP.padding), ...edges.flatMap((e) => e.points.map((p) => p.x + GAP.padding)));
  const height = Math.max(layout.height, ...all.map((r) => r.y + r.height + GAP.padding), ...edges.flatMap((e) => e.points.map((p) => p.y + GAP.padding)));
  return { width, height, orientation: input.orientation, nodes, pills, edges, notes: [], connectors: [] };
}
