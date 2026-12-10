import type { LayoutEdge, LayoutInput, LayoutOptions, Orientation } from '../types.js';

/** The slice of ELK's JSON this package reads and writes. Declared here, not imported, so only `elk.ts` ever names `elkjs`. */
export type ElkLabel = { text: string; width: number; height: number; x?: number; y?: number };
export type ElkPort = { id: string; width: number; height: number; layoutOptions: Record<string, string>; x?: number; y?: number };
export type ElkChild = {
  id: string;
  width: number;
  height: number;
  layoutOptions?: Record<string, string>;
  ports?: ElkPort[];
  x?: number;
  y?: number;
};
export type ElkSection = { id: string; startPoint: { x: number; y: number }; endPoint: { x: number; y: number }; bendPoints?: { x: number; y: number }[] };
export type ElkEdge = { id: string; sources: string[]; targets: string[]; labels?: ElkLabel[]; sections?: ElkSection[] };
export type ElkGraph = { id: string; layoutOptions: Record<string, string>; children: ElkChild[]; edges: ElkEdge[]; width?: number; height?: number };

/** A fixed seed, so a flow lays out the same way every time it is opened (spec §9.3). */
export const ELK_SEED = 7;
export const GAP = { node: 40, layer: 72, edgeNode: 24, padding: 32 } as const;

/** A Decision's ports: one in, and outs on distinct sides (spec §9.3: top, right, bottom). More than three share sides in turn. */
const PORT_SIDES: Record<Orientation, { in: string; out: readonly string[] }> = {
  landscape: { in: 'WEST', out: ['EAST', 'NORTH', 'SOUTH'] },
  portrait: { in: 'NORTH', out: ['SOUTH', 'WEST', 'EAST'] },
};

const inPortId = (nodeId: string): string => `${nodeId}#in`;
const outPortId = (nodeId: string, slot: number): string => `${nodeId}#out${slot}`;

/**
 * Outgoing edges of one Decision get slots: forward edges first, in the order they were given (flow order of the caller),
 * then loops, so a loop takes the side no forward branch needed.
 */
export function decisionSlots(edges: readonly LayoutEdge[], nodeId: string): Map<string, number> {
  const mine = edges.filter((e) => e.source === nodeId);
  const ordered = [...mine.filter((e) => !e.loop), ...mine.filter((e) => e.loop)];
  return new Map(ordered.map((e, i) => [e.id, i]));
}

export function toElkGraph(input: LayoutInput, options: LayoutOptions): ElkGraph {
  const direction = input.orientation === 'landscape' ? 'RIGHT' : 'DOWN';
  const slotsOf = new Map<string, Map<string, number>>();
  const children: ElkChild[] = input.nodes.map((node) => {
    if (node.shape !== 'decision') return { id: node.id, width: node.width, height: node.height };
    const slots = decisionSlots(input.edges, node.id);
    slotsOf.set(node.id, slots);
    const sides = PORT_SIDES[input.orientation];
    const port = (id: string, side: string): ElkPort => ({ id, width: 0, height: 0, layoutOptions: { 'elk.port.side': side } });
    const ports: ElkPort[] = [port(inPortId(node.id), sides.in)];
    for (let slot = 0; slot < Math.max(1, slots.size); slot += 1) ports.push(port(outPortId(node.id, slot), sides.out[slot % sides.out.length] ?? sides.out[0]!));
    return { id: node.id, width: node.width, height: node.height, layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE' }, ports };
  });
  const edges: ElkEdge[] = input.edges.map((e) => {
    const source = slotsOf.has(e.source) ? outPortId(e.source, slotsOf.get(e.source)?.get(e.id) ?? 0) : e.source;
    const target = slotsOf.has(e.target) ? inPortId(e.target) : e.target;
    const labels = e.label === null ? undefined : [{ text: e.label, ...options.labelSize(e.label) }];
    return { id: e.id, sources: [source], targets: [target], ...(labels === undefined ? {} : { labels }) };
  });
  const layoutOptions: Record<string, string> = {
    'elk.algorithm': 'layered',
    'elk.direction': direction,
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.randomSeed': String(ELK_SEED),
    // The caller's node order IS the flow order (FL-3); ELK keeps it, and breaks cycles at the edges that point backwards in it.
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
    'elk.spacing.nodeNode': String(GAP.node),
    'elk.layered.spacing.nodeNodeBetweenLayers': String(GAP.layer),
    'elk.layered.spacing.edgeNodeBetweenLayers': String(GAP.edgeNode),
    'elk.padding': `[top=${GAP.padding},left=${GAP.padding},bottom=${GAP.padding},right=${GAP.padding}]`,
  };
  return { id: 'root', layoutOptions, children, edges };
}
