/**
 * The Timeline graph's fixed geometry (WTG Part 4 T5; cases 29.314, 29.318, 29.323). Every number here is one the spec names:
 * a 28 px bar on a 40 px row pitch, a 112 px column on a 120 px pitch on a phone, the three zoom presets and their clamp.
 */
// The pin's 14 px is the project Timeline's one `PIN_PX` (29.116 scans app-core for a second sum); this view reads it, it does not restate it.
import { PIN_PX as PIN_LABEL_PX } from '../timeline/timeline-layout.js';
import { addDays } from './days.js';
import type { View } from './draw-types.js';

export const BAR_H = 28;
export const ROW_PITCH = 40;
export const HEADING_H = 34;
export const COL_W = 112;
export const COL_PITCH = 120;
export const LONG_BAR_PX = 150;
export const KEY_PX = 64;
export const KEY_INSIDE_MIN_PX = 64;
export const PIN_INSIDE_MIN_PX = 82;
export const DIAMOND = 28;
export const LANE_GAP = 12;
export const LOOP_PAD = 60;
export const PPD_MIN = 4;
export const PPD_MAX = 96;
export const ZOOM = { day: 56, week: 24, month: 8 } as const;
export type ZoomName = keyof typeof ZOOM;
export const clampPpd = (n: number): number => Math.min(PPD_MAX, Math.max(PPD_MIN, n));
export const zoomNameOf = (ppd: number): ZoomName | null => (Object.entries(ZOOM).find(([, v]) => v === ppd)?.[0] as ZoomName | undefined) ?? null;
/** The preset a free zoom (Ctrl + wheel) is nearest to, by ratio: the radio group shows it lit while the reader is between two. */
export const nearestZoom = (ppd: number): ZoomName =>
  (Object.entries(ZOOM) as [ZoomName, number][]).reduce((best, [name, v]) => (Math.abs(Math.log(ppd / v)) < Math.abs(Math.log(ppd / ZOOM[best])) ? name : best), 'week' as ZoomName);

/** The scroll offset that keeps the day under `anchorPx` (a distance from the viewport's start) where it was when ppd changes. */
export const anchorScroll = (scroll: number, anchorPx: number, oldPpd: number, newPpd: number): number => ((scroll + anchorPx) * newPpd) / oldPpd - anchorPx;

/**
 * Where the key and the pin go on a bar `width` px wide (TG-11, PK-4). A bar too narrow for its key shows it after the bar; a pin that does not fit
 * inside the bar's end follows the key. `labelPx` is what packing must reserve to the right of the bar (the key, plus 14 px when the pin follows it).
 */
export function keyAndPin(width: number, hasPin: boolean): { keyOutside: boolean; pinAt: 'inside' | 'after-key' | null; labelPx: number } {
  const keyOutside = width < (hasPin ? PIN_INSIDE_MIN_PX : KEY_INSIDE_MIN_PX);
  return { keyOutside, pinAt: hasPin ? (keyOutside ? 'after-key' : 'inside') : null, labelPx: keyOutside ? KEY_PX + (hasPin ? PIN_LABEL_PX : 0) : 0 };
}

/**
 * The IST days a view covers (WTG4 T7): `from` is the first day at or after the view's leading edge, `to` the last VISIBLE day, inclusive like the
 * chunk window (`x1` is the exclusive edge where the next day begins). A phone's canvas starts `padPx` below the top (the lane headings).
 */
export function windowDays(view: View, ppd: number, originDay: string, orientation: 'landscape' | 'portrait', padPx = 0): { from: string; to: string } {
  const a = orientation === 'portrait' ? view.y0 - padPx : view.x0;
  const b = orientation === 'portrait' ? view.y1 - padPx : view.x1;
  return { from: addDays(originDay, Math.floor(Math.max(0, a) / ppd)), to: addDays(originDay, Math.max(Math.floor(Math.max(0, a) / ppd), Math.ceil(b / ppd) - 1)) };
}
