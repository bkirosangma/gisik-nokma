import type { FlowLayout, Orientation, Point, Rect } from '../types.js';

/**
 * What the app hands the scene. Nothing here is a domain type: `apps/web` (or app-core's `flow-model.ts`) maps a `FlowRead` to
 * these, so the package draws any flow and never imports `@gisik-nokma/domain`.
 */
/** The state category's name, relayed by the app from the domain's `stateCategorySchema`; the package never restates the list (29.150). */
export type SceneCategory = string;

export type SceneNode = {
  id: string;
  shape: 'ticket' | 'decision';
  /** `null` for a draft: it has no key until it is published. */
  key: string | null;
  /** A ticket's title, or a Decision's question. */
  title: string;
  draft: boolean;
  /** The state's NAME, drawn next to the dot so status is never colour alone (WG-10). */
  statusWord: string;
  category: SceneCategory;
  assigneeInitials: string | null;
  /** 1 for a first run; "↺2" after the key from 2 on (WG-1). */
  round: number;
  waitForAll: boolean;
  /** FL-3: gets an automatic Start / End pill. */
  start: boolean;
  end: boolean;
  /** PS-8: set when the ticket was closed "Not taken". `chip` is the word, `tooltip` the sentence. */
  notTaken: { chip: string; tooltip: string } | null;
  /** A Decision's current outcome, and how many passes it has recorded (WG-8). */
  outcome: string | null;
  passCount: number;
  notes: SceneNoteIn[];
};

export type SceneNoteIn = { id: string; title: string };

export type SceneEdge = {
  /** `leads_to`: `source>target`. `blocks`: `source~target`. */
  id: string;
  kind: 'leads_to' | 'blocks';
  source: string;
  target: string;
  label: string | null;
  /** FL-3's back edge, supplied by the caller. */
  loop: boolean;
  /** How many passes took this edge (Decision label = the pass's final outcome). 0 for any other edge. */
  taken: number;
  /** `true` full weight, `false` drawn at 40% ("not chosen"), `null` not a Decision's choice. */
  chosen: boolean | null;
  tooltip: string | null;
};

export type SceneInput = { nodes: readonly SceneNode[]; edges: readonly SceneEdge[]; orientation: Orientation; phone: boolean };

export type DrawnNode = {
  node: SceneNode;
  /** The drawn shape. */
  rect: Rect;
  /** Wrapped title lines, with the ellipsis already applied. */
  lines: string[];
  /** The placed box: the shape plus its note stack. */
  box: Rect;
};

export type DrawnPill = { kind: 'start' | 'end'; nodeId: string; rect: Rect };

export type DrawnEdge = {
  edge: SceneEdge;
  points: Point[];
  /** An SVG path with rounded corners. */
  path: string;
  /** Muted: it touches a Not-taken ticket. */
  muted: boolean;
  label: { text: string; rect: Rect } | null;
};

export type DrawnNote = {
  id: string;
  ticketId: string;
  rect: Rect;
  lines: string[];
  /** `n` for the "+N notes" block that opens the ticket's Notes, else `null`. */
  more: number | null;
};

export type NoteConnector = { ticketId: string; points: Point[] };

export type Scene = {
  width: number;
  height: number;
  orientation: Orientation;
  nodes: DrawnNode[];
  pills: DrawnPill[];
  edges: DrawnEdge[];
  notes: DrawnNote[];
  /** Dotted, no arrowhead (WG-7). */
  connectors: NoteConnector[];
};

export type { FlowLayout };
