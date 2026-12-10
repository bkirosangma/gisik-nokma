/**
 * The layout's vocabulary (spec §9.3). Nothing here knows a ticket: the app maps a `FlowRead` to these, so this package
 * never imports `@gisik-nokma/domain` and the renderer can draw any labelled graph.
 */
export type Orientation = 'landscape' | 'portrait';
export type NodeShape = 'ticket' | 'decision';

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

/** One box the layout places. The size is MEASURED (`measure.ts`), never a constant, so a wrapped phone title cannot overlap its neighbour. */
export type LayoutNode = {
  id: string;
  shape: NodeShape;
  /** The DRAWN shape's size. */
  width: number;
  height: number;
};

/** `loop` is FL-3's back edge, supplied by the caller: the layout never decides it. */
export type LayoutEdge = { id: string; source: string; target: string; label: string | null; loop: boolean };

/** `nodes` arrive in FLOW ORDER (FL-3). That order is ELK's model order, which is what makes a layout reproducible. */
export type LayoutInput = {
  nodes: readonly LayoutNode[];
  edges: readonly LayoutEdge[];
  orientation: Orientation;
};

export type PlacedNode = Rect & { id: string };
export type RoutedEdge = { id: string; points: Point[]; label: Rect | null };
export type FlowLayout = { width: number; height: number; orientation: Orientation; nodes: PlacedNode[]; edges: RoutedEdge[] };

export type LayoutOptions = {
  /** Measured size of an edge-label pill for this text. */
  labelSize: (text: string) => { width: number; height: number };
};
