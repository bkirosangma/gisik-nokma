import type { Orientation, Point, Rect } from '../types.js';
import type { Scene } from '../scene/types.js';

export type Pick =
  | { kind: 'node'; id: string }
  | { kind: 'note'; id: string; ticketId: string; more: number | null }
  | { kind: 'add'; id: string };

const HANDLE = 22;
/** The repo's tap-target floor, in SCREEN px (docs/hig-adoption-brief.md): the handle is drawn 22 world px but is hit across at least this much on screen. */
const TAP_TARGET = 44;
const inside = (p: Point, r: Rect, slack = 0): boolean => p.x >= r.x - slack && p.x <= r.x + r.width + slack && p.y >= r.y - slack && p.y <= r.y + r.height + slack;

/** The "+" handle that follows a node (WG-4): after it on the flow's axis, 6 px off the shape. */
export function handleRect(shape: Rect, orientation: Orientation): Rect {
  return orientation === 'landscape'
    ? { x: shape.x + shape.width + 6, y: shape.y + shape.height / 2 - HANDLE / 2, width: HANDLE, height: HANDLE }
    : { x: shape.x + shape.width / 2 - HANDLE / 2, y: shape.y + shape.height + 6, width: HANDLE, height: HANDLE };
}

/**
 * What is under a WORLD point. The camera holds the pointer captured while it pans, so a `click` never reaches a node element;
 * picking is geometry on the scene instead, which is also what makes it testable without a browser. The handle wins over the
 * node it follows, a note over nothing under it, a node last.
 */
export function pickAt(scene: Scene, world: Point, handleFor: string | null, zoom = 1): Pick | null {
  if (handleFor !== null) {
    const drawn = scene.nodes.find((n) => n.node.id === handleFor);
    // slop: at zoom 0.2 the drawn handle is 4 screen px, so the hit area grows to TAP_TARGET screen px (never shrinks below the drawn size)
    const slop = Math.max(0, (TAP_TARGET / Math.max(zoom, 0.01) - HANDLE) / 2);
    if (drawn !== undefined && inside(world, handleRect(drawn.rect, scene.orientation), slop)) return { kind: 'add', id: handleFor };
  }
  const asPick = (note: Scene['notes'][number]): Pick => ({ kind: 'note', id: note.id, ticketId: note.ticketId, more: note.more });
  for (const note of scene.notes) if (inside(world, note.rect)) return asPick(note);
  for (const drawn of scene.nodes) if (inside(world, drawn.rect)) return { kind: 'node', id: drawn.node.id };
  // A note block is 40 px tall: on screen it is hit across at least TAP_TARGET too. The slop only reaches what no block or card covers,
  // and the NEAREST block wins, so the 8 px gap between two blocks is shared, not stolen.
  let best: { note: Scene['notes'][number]; gap: number } | null = null;
  for (const note of scene.notes) {
    const slopX = Math.max(0, (TAP_TARGET / Math.max(zoom, 0.01) - note.rect.width) / 2);
    const slopY = Math.max(0, (TAP_TARGET / Math.max(zoom, 0.01) - note.rect.height) / 2);
    if (!inside(world, { x: note.rect.x - slopX, y: note.rect.y - slopY, width: note.rect.width + 2 * slopX, height: note.rect.height + 2 * slopY })) continue;
    const gap = Math.hypot(Math.max(note.rect.x - world.x, 0, world.x - note.rect.x - note.rect.width), Math.max(note.rect.y - world.y, 0, world.y - note.rect.y - note.rect.height));
    if (best === null || gap < best.gap) best = { note, gap };
  }
  return best === null ? null : asPick(best.note);
}

/** The node whose drawn shape is under a WORLD point, other than `except`: where a link dragged from the "+" handle would land. */
export function nodeAt(scene: Scene, world: Point, except: string | null): string | null {
  for (const drawn of scene.nodes) if (drawn.node.id !== except && inside(world, drawn.rect)) return drawn.node.id;
  return null;
}
