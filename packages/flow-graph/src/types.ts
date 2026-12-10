/**
 * The layout's vocabulary (spec §9.3). Nothing here knows a ticket: the app maps a `FlowRead` to these, so this package
 * never imports `@gisik-nokma/domain` and the renderer can draw any labelled graph.
 */
export type Orientation = 'landscape' | 'portrait';
export type NodeShape = 'ticket' | 'decision';

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

/** One box the layout places. The size is MEASURED (`measure.ts`), never a constant, so a wrapped phone title cannot overlap its neighbour. */
/** Px between a shape and its note stack, and between two note blocks. */
export const NOTE_GAP = 8;
export type NoteStack = { width: number; height: number };

export type LayoutNode = {
  id: string;
  shape: NodeShape;
  /** The DRAWN shape's size. */
  width: number;
  height: number;
  /**
   * The size of the stack of note blocks that sits beside the shape (WG-7): below it in landscape, to its right in portrait. The
   * placed box grows to hold it (`boxSize`), and the node's edges still meet the SHAPE (fixed ports), never the note column.
   */
  notes?: NoteStack;
};

/** `loop` is FL-3's back edge, supplied by the caller: the layout never decides it. */
export type LayoutEdge = { id: string; source: string; target: string; label: string | null; loop: boolean };

/** `nodes` arrive in FLOW ORDER (FL-3). That order is ELK's model order, which is what makes a layout reproducible. */
export type LayoutInput = {
  nodes: readonly LayoutNode[];
  edges: readonly LayoutEdge[];
  orientation: Orientation;
};

/** `width`/`height` are the PLACED BOX: the shape plus any reserved note space. The shape sits at the box's top-left. */
export type PlacedNode = Rect & { id: string };
export type RoutedEdge = { id: string; points: Point[]; label: Rect | null };
export type FlowLayout = { width: number; height: number; orientation: Orientation; nodes: PlacedNode[]; edges: RoutedEdge[] };

export type LayoutOptions = {
  /** Measured size of an edge-label pill for this text. */
  labelSize: (text: string) => { width: number; height: number };
};

/**
 * The box a node occupies in the layout: its shape, plus the note stack beside it. The shape sits at the box's top-left.
 * Landscape stacks the notes under the shape (the box is as wide as the wider of the two); portrait puts them to its right.
 */
export function boxSize(node: LayoutNode, orientation: Orientation): { width: number; height: number } {
  if (node.notes === undefined) return { width: node.width, height: node.height };
  return orientation === 'landscape'
    ? { width: Math.max(node.width, node.notes.width), height: node.height + NOTE_GAP + node.notes.height }
    : { width: node.width + NOTE_GAP + node.notes.width, height: Math.max(node.height, node.notes.height) };
}
