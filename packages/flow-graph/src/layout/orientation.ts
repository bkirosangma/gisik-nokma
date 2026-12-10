import type { Orientation } from '../types.js';

/** Spec §9.3: narrower than 40rem is portrait (`ui.css:1059`), else landscape. The CONTAINER decides, not the device. */
export const PORTRAIT_BELOW_REM = 40;

export function orientationFor(containerWidthPx: number, remPx = 16): Orientation {
  return containerWidthPx < PORTRAIT_BELOW_REM * remPx ? 'portrait' : 'landscape';
}
