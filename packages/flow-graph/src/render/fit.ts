import type { Point, Rect } from '../types.js';

export type Camera = { x: number; y: number; zoom: number };
export const ZOOM = { min: 0.2, max: 2.5 } as const;

/**
 * The camera that shows `bounds` whole inside a viewport, centred, never larger than 1:1 (a three-node flow is not blown up) and
 * never below the minimum zoom (a 300-node flow is legible when zoomed, not a speck). `padding` is in screen px.
 */
export function fitCamera(bounds: { width: number; height: number }, viewport: { width: number; height: number }, padding = 24): Camera {
  const availableW = Math.max(1, viewport.width - 2 * padding);
  const availableH = Math.max(1, viewport.height - 2 * padding);
  const zoom = Math.min(ZOOM.max, 1, Math.max(ZOOM.min, Math.min(availableW / Math.max(1, bounds.width), availableH / Math.max(1, bounds.height))));
  return { zoom, x: (bounds.width - viewport.width / zoom) / 2, y: (bounds.height - viewport.height / zoom) / 2 };
}

/** The camera that centres `rect` at `zoom` (a node the person selected from the list, or a Back that returns to it). */
export function centreCamera(rect: Rect, viewport: { width: number; height: number }, zoom: number): Camera {
  const z = Math.min(ZOOM.max, Math.max(ZOOM.min, zoom));
  return { zoom: z, x: rect.x + rect.width / 2 - viewport.width / z / 2, y: rect.y + rect.height / 2 - viewport.height / z / 2 };
}

/** True when `rect` is entirely inside the camera's view. */
export function isVisible(rect: Rect, camera: Camera, viewport: { width: number; height: number }): boolean {
  const right = camera.x + viewport.width / camera.zoom;
  const bottom = camera.y + viewport.height / camera.zoom;
  return rect.x >= camera.x && rect.y >= camera.y && rect.x + rect.width <= right && rect.y + rect.height <= bottom;
}

export const centreOf = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
