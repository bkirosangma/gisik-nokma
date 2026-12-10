import { boxSize, type LayoutEdge, type LayoutInput, type LayoutOptions, type Orientation } from '../types.js';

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

/** A node with reserved note space gives up the side its notes sit on (spec WG-7): a Decision's branches then use two sides, not three. */
const NOTE_SIDES: Record<Orientation, { in: string; out: readonly string[] }> = {
  landscape: { in: 'WEST', out: ['EAST', 'NORTH'] },
  portrait: { in: 'NORTH', out: ['SOUTH', 'WEST'] },
};

/** Where a port sits on the SHAPE (relative to the box's top-left), `index` of `count` on a side that holds several. */
function portPosition(side: string, index: number, count: number, shape: { width: number; height: number }): { x: number; y: number } {
  const t = (index + 1) / (count + 1);
  switch (side) {
    case 'WEST': return { x: 0, y: shape.height * t };
    case 'EAST': return { x: shape.width, y: shape.height * t };
    case 'NORTH': return { x: shape.width * t, y: 0 };
    default: return { x: shape.width * t, y: shape.height };
  }
}

export function toElkGraph(input: LayoutInput, options: LayoutOptions): ElkGraph {
  const direction = input.orientation === 'landscape' ? 'RIGHT' : 'DOWN';
  const slotsOf = new Map<string, Map<string, number>>();
  const children: ElkChild[] = input.nodes.map((node) => {
    const noted = node.notes !== undefined;
    const box = boxSize(node, input.orientation);
    if (node.shape !== 'decision' && !noted) return { id: node.id, ...box };
    // A plain ticket with notes has one out port that every outgoing edge shares; a Decision gets one per outgoing edge.
    const slots = node.shape === 'decision' ? decisionSlots(input.edges, node.id) : new Map(input.edges.filter((e) => e.source === node.id).map((e) => [e.id, 0] as const));
    slotsOf.set(node.id, slots);
    const sides = noted ? NOTE_SIDES[input.orientation] : PORT_SIDES[input.orientation];
    const outs = node.shape === 'decision' ? Math.max(1, slots.size) : 1;
    const outSide = (slot: number): string => sides.out[slot % sides.out.length] ?? sides.out[0]!;
    const perSide = new Map<string, number>();
    for (let slot = 0; slot < outs; slot += 1) perSide.set(outSide(slot), (perSide.get(outSide(slot)) ?? 0) + 1);
    const seen = new Map<string, number>();
    const make = (id: string, side: string, index: number, count: number): ElkPort => ({
      id,
      width: 0,
      height: 0,
      layoutOptions: { 'elk.port.side': side },
      ...(noted ? { ...portPosition(side, index, count, node) } : {}),
    });
    const ports: ElkPort[] = [make(inPortId(node.id), sides.in, 0, 1)];
    for (let slot = 0; slot < outs; slot += 1) {
      const side = outSide(slot);
      const index = seen.get(side) ?? 0;
      seen.set(side, index + 1);
      ports.push(make(outPortId(node.id, slot), side, index, perSide.get(side) ?? 1));
    }
    return { id: node.id, ...box, layoutOptions: { 'elk.portConstraints': noted ? 'FIXED_POS' : 'FIXED_SIDE' }, ports };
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
