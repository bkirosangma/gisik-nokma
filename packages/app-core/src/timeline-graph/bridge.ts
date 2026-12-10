import { ScrollAdapter, packLane, packScale, routeEdge, routeLoop, type Box, type Clock, type Pt, type ViewportDriver } from '@gisik-nokma/viewport';
import type { Bounds, View } from './draw-types.js';
import type { PackItem, Packer, Router } from './scene.js';

export type Windowed = {
  /** Part 1's scroll adapter: the time axis (x) of the scroller. */
  driver: ViewportDriver;
  /** The quantised window now. `onWindow` reports each change after this one. */
  current(): View;
  onWindow(cb: (v: View) => void): () => void;
  /**
   * The adapter zooms on its own (Ctrl + wheel, a pinch, `+` and `-`): this reports the scale it moved to, so the view can lay the bars out at
   * the same px per day. The adapter draws nothing; without this a Ctrl + wheel would rescale the scroll position under bars that did not.
   */
  onScale(cb: (ppd: number) => void): () => void;
  destroy(): void;
};

export type AttachOptions = {
  /** `x`: time runs left to right (default). `y`: time runs down (a phone, PK-7); the other axis is the scroller's native one. */
  axis?: 'x' | 'y';
  /** `onWindow` fires only when an edge of the window crosses a multiple of this many px, so React renders a few times a second, never per frame. */
  quantisePx: number;
  /** The day at scroll x = 0. */
  firstDay: number;
  /** The px per day the draw list was laid out at (the adapter's starting scale). */
  ppd: number;
  /** How many days the surface draws (the adapter caps its zoom with it). */
  extentDays: () => number;
  todayDay?: () => number;
  /** A test drives frames by hand; the browser clock otherwise. */
  clock?: Clock;
};

/**
 * Wire Part 1's scroll adapter to a scroller: `el` is the `overflow: auto` element and its FIRST child the painter's canvas
 * (the surface the adapter scrolls). The adapter owns the time axis; the window's y is the same scroller's native
 * `scrollTop`, whose scroll events wake the same frame loop. The window is the viewport rounded OUT to `quantisePx`, so it
 * always covers what is on screen. This is the only file in `timeline-graph/` that imports `@gisik-nokma/viewport`.
 */
export function attachDriver(el: HTMLElement, opts: AttachOptions): Windowed {
  const adapter = new ScrollAdapter({
    element: el,
    axis: opts.axis ?? 'x',
    firstDay: opts.firstDay,
    scale: opts.ppd,
    extentDays: opts.extentDays,
    ...(opts.todayDay === undefined ? {} : { todayDay: opts.todayDay }),
    ...(opts.clock === undefined ? {} : { clock: opts.clock }),
  });
  const vertical = opts.axis === 'y';
  const q = (n: number): number => Math.floor(n / opts.quantisePx) * opts.quantisePx;
  const read = (): View => {
    const time = (adapter.offset() - opts.firstDay) * adapter.scale();
    const x = vertical ? el.scrollLeft : time;
    const y = vertical ? time : el.scrollTop;
    return { x0: q(x), x1: q(x + el.clientWidth) + opts.quantisePx, y0: q(y), y1: q(y + el.clientHeight) + opts.quantisePx };
  };
  const listeners = new Set<(v: View) => void>();
  const scaleListeners = new Set<(ppd: number) => void>();
  let view = read();
  let last = keyOf(view);
  let lastScale = adapter.scale();
  const stop = adapter.onFrame(() => {
    if (adapter.scale() !== lastScale) {
      lastScale = adapter.scale();
      for (const cb of [...scaleListeners]) cb(lastScale);
    }
    const next = read();
    const key = keyOf(next);
    if (key === last) return;
    last = key;
    view = next;
    for (const cb of [...listeners]) cb(next);
  });
  return {
    driver: adapter,
    current: () => view,
    onWindow: (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    onScale: (cb) => {
      scaleListeners.add(cb);
      return () => void scaleListeners.delete(cb);
    },
    destroy: () => {
      stop();
      listeners.clear();
      scaleListeners.clear();
      adapter.destroy();
    },
  };
}

const keyOf = (v: View): string => `${v.x0}|${v.x1}|${v.y0}|${v.y1}`;

/**
 * Glide (or jump) so the day `day` sits `leadPx` px after the viewport's leading edge. The adapter's offset is a day (fractional); this is the
 * one place a day and a px lead meet, so a caller says "Today, 320 px in" without knowing the scale.
 */
export function scrollTo(w: Windowed, target: { day: number; leadPx: number }, smooth: boolean): void {
  w.driver.animateTo({ offset: target.day - target.leadPx / w.driver.scale() }, { instant: !smooth });
}

const toBox = (b: Bounds): Box => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 });
const fmt = (n: number): string => String(Math.round(n * 100) / 100);

/** The router's points as an axis-aligned `M x y H x V y` path, so a test can parse it (29.320). */
export function pointsToPath(points: readonly Pt[]): string {
  const [first, ...rest] = points;
  if (first === undefined) return '';
  let d = `M${fmt(first.x)} ${fmt(first.y)}`;
  let prev = first;
  for (const p of rest) {
    d += p.y === prev.y ? `H${fmt(p.x)}` : p.x === prev.x ? `V${fmt(p.y)}` : `L${fmt(p.x)} ${fmt(p.y)}`;
    prev = p;
  }
  return d;
}

/**
 * Part 1's packer behind this plan's `Packer` shape: each lane packed on its own at the BUCKETED scale `packScale(ppd)` (rows never change
 * mid-gesture), every segment of an item taken into account (an item's gap between periods can hold another item's bar, PK-1).
 */
export const packLanes: Packer = (items: PackItem[], o) => {
  const byLane = new Map<string, PackItem[]>();
  for (const it of items) byLane.set(it.lane, [...(byLane.get(it.lane) ?? []), it]);
  const rowOf = new Map<string, number>();
  const rowCount = new Map<string, number>();
  for (const [lane, list] of byLane) {
    const byId = new Map(list.map((i) => [i.id, i]));
    const r = packLane(list.map((i) => ({ id: i.id, key: i.key, segments: i.spans })), {
      ppd: packScale(o.ppd),
      labelPx: (item, segIndex) => byId.get(item.id)?.labelPx[segIndex] ?? 0,
    });
    for (const [id, row] of r.rowOf) rowOf.set(id, row);
    rowCount.set(lane, r.rows);
  }
  return { rowOf, rowCount };
};

export const router: Router = {
  edge: (from, to, obstacles, orientation) => {
    const r = routeEdge(toBox(from), toBox(to), obstacles.map(toBox), orientation);
    return { d: pointsToPath(r.points), label: r.label };
  },
  loop: (from, to, obstacles, orientation) => {
    const r = routeLoop(toBox(from), toBox(to), obstacles.map(toBox), orientation);
    return { d: r.d, label: r.label };
  },
};
