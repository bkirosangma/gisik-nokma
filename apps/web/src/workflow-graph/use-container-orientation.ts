import { useLayoutEffect, useState, type RefObject } from 'react';
import { orientationFor, type Orientation } from '@gisik-nokma/flow-graph';

const remPx = (): number => Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/**
 * Portrait below 40rem of the graph's own container, else landscape (spec §9.3), following the container as the sheet is resized
 * or goes full screen. `null` until the first measurement, which happens before paint, so the first layout is never wasted on a
 * guess.
 */
export function useContainerOrientation(ref: RefObject<HTMLElement | null>, measure: (el: HTMLElement) => number): Orientation | null {
  const [orientation, setOrientation] = useState<Orientation | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const apply = (): void => setOrientation(orientationFor(measure(el), remPx()));
    apply();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, measure]);
  return orientation;
}
