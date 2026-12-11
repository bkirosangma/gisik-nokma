import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type { TimelineTrayItem } from '@gisik-nokma/domain';
import { dayNumber } from './days.js';
import { attachDriver, packLanes, router, scrollTo, type Windowed } from './bridge.js';
import { DrawIndex } from './draw-index.js';
import type { View } from './draw-types.js';
import { ZOOM, anchorScroll, clampPpd, type ZoomName } from './geometry.js';
import { TimelineLegend } from './legend.js';
import { readFlag, writeFlag } from './model.js';
import { TimelinePainter } from './painter.js';
import { buildScene, extentOf, type SceneEdge, type SceneEntry, type SceneLane, type SceneOptions } from './scene.js';
import { TimelineToolbar } from './toolbar.js';
import { TimelineTray } from './tray.js';

export type TimelineGraphProps = {
  entries: readonly SceneEntry[];
  edges: readonly SceneEdge[];
  tray: readonly TimelineTrayItem[];
  trayTotal?: number;
  today: string;
  orientation: 'landscape' | 'portrait';
  selectedId: string | null;
  onSelect: (ticketId: string) => void;
  onOpenField: (ticketId: string, field: 'dates' | 'estimate') => void;
  lanes?: readonly SceneLane[];
  edgeScope?: SceneOptions['edges'];
  lit?: ReadonlySet<string> | null;
  originDay?: string;
  spanDays?: number;
  /** localStorage key of the Planned vs actual switch ("per browser"). */
  storageKey: string;
  onMoreTray?: () => void;
  className?: string;
};

/** The quantum of a window change and the lead the painter has before a bar enters the view: the values 29.301 measured (`timeline-stress.tsx`). */
const QUANTISE_PX = 128;
const OVERSCAN_PX = 256;
const DEFAULT_LANES: readonly SceneLane[] = [{ id: 'flow', heading: null }];
/** Where Today lands from the leading edge: 320 px in on a desktop, 160 on a phone. */
const TODAY_LEAD = { landscape: 320, portrait: 160 } as const;

/**
 * The Timeline graph's shell (WTG Part 4 T5; the sheet now, Home in T7): toolbar and legend above, the scroller (Part 1's adapter, through
 * `attachDriver`) with the painter inside, and the tray below it, OUTSIDE the scrolling canvas (29.322). Zoom re-attaches the adapter at the new
 * scale and puts the day under the anchor back where it was (29.314).
 */
export function TimelineGraph(p: TimelineGraphProps): ReactElement {
  const portrait = p.orientation === 'portrait';
  const [ppd, setPpd] = useState<number>(ZOOM.week);
  const [planned, setPlanned] = useState<boolean>(() => readFlag(p.storageKey));
  const [view, setView] = useState<View>({ x0: 0, x1: 0, y0: 0, y1: 0 });
  const host = useRef<HTMLDivElement | null>(null);
  const win = useRef<Windowed | null>(null);
  /** The scroll position a zoom (or the first paint) wants once the canvas has its new size. */
  const pending = useRef<number | null>(null);
  const placedToday = useRef(false);
  /** The origin and scale the canvas was last attached at: a shift of the origin (data arriving before it) moves the scroll with it. */
  const attachedAt = useRef<{ originDay: string; ppd: number; orientation: string } | null>(null);

  // The drawn extent only grows: a live change that moves the first bar earlier must not slide the canvas under the reader's scroll.
  const seen = useRef<{ originDay: string; endDay: number } | null>(null);
  const extent = useMemo(() => {
    const next = p.originDay !== undefined && p.spanDays !== undefined ? { originDay: p.originDay, spanDays: p.spanDays } : extentOf(p.entries, p.today);
    const endDay = dayNumber(next.originDay) + next.spanDays;
    const held = seen.current;
    const originDay = held !== null && held.originDay < next.originDay && p.originDay === undefined ? held.originDay : next.originDay;
    const end = held !== null && p.originDay === undefined ? Math.max(held.endDay, endDay) : endDay;
    seen.current = { originDay, endDay: end };
    return { originDay, spanDays: end - dayNumber(originDay) };
  }, [p.entries, p.today, p.originDay, p.spanDays]);
  const lanes = p.lanes ?? DEFAULT_LANES;
  const scene = useMemo(
    () => buildScene(p.entries, p.edges, { today: p.today, ...extent, ppd, orientation: p.orientation, plannedVsActual: planned, lanes, selectedId: p.selectedId, edges: p.edgeScope ?? 'all', lit: p.lit ?? null }, packLanes, router),
    [p.entries, p.edges, p.today, extent, ppd, planned, p.orientation, lanes, p.selectedId, p.edgeScope, p.lit],
  );
  const index = useMemo(() => new DrawIndex(scene.draws), [scene.draws]);
  const spanRef = useRef(extent.spanDays);
  spanRef.current = extent.spanDays;
  const todayPxRef = useRef(scene.todayPx);
  todayPxRef.current = scene.todayPx;

  useLayoutEffect(() => {
    const el = host.current;
    if (el === null) return undefined;
    const was = attachedAt.current;
    // Data that arrives BEFORE the held origin moves every bar right by the shift: scroll by the same, so the reader's view does not slide.
    const shifted = was !== null && was.ppd === ppd && was.orientation === p.orientation && was.originDay !== extent.originDay
      ? Math.max(0, (portrait ? el.scrollTop : el.scrollLeft) + (dayNumber(was.originDay) - dayNumber(extent.originDay)) * ppd)
      : null;
    attachedAt.current = { originDay: extent.originDay, ppd, orientation: p.orientation };
    const target = pending.current ?? shifted ?? (placedToday.current ? null : Math.max(0, todayPxRef.current - TODAY_LEAD[p.orientation]));
    pending.current = null;
    placedToday.current = true;
    if (target !== null) {
      if (portrait) el.scrollTop = target;
      else el.scrollLeft = target;
    }
    const w = attachDriver(el, { axis: portrait ? 'y' : 'x', quantisePx: QUANTISE_PX, firstDay: dayNumber(extent.originDay), ppd, extentDays: () => spanRef.current, todayDay: () => dayNumber(p.today) });
    win.current = w;
    setView(w.current());
    const off = w.onWindow((v) => setView(v));
    // The adapter's own zoom (Ctrl + wheel, `+` / `-`) is the reader zooming: lay the bars out at its scale, so the scroll it anchored still
    // points at the same day (a re-attach starts the adapter at the new scale, with the scroll where it put it).
    const offScale = w.onScale((s) => setPpd((cur) => (Math.abs(s - cur) < 0.01 ? cur : clampPpd(s))));
    return () => {
      off();
      offScale();
      w.destroy();
      win.current = null;
    };
  }, [ppd, p.orientation, extent.originDay]); // eslint-disable-line react-hooks/exhaustive-deps

  // A change of the canvas's size (live data) must reach the window: the adapter's window is the scroller's, the canvas is React's.
  useEffect(() => {
    if (win.current !== null) setView(win.current.current());
  }, [scene.width, scene.height]);

  const todayTo = (smooth: boolean): void => {
    if (win.current === null) return;
    scrollTo(win.current, { day: dayNumber(p.today), leadPx: TODAY_LEAD[p.orientation] }, smooth);
  };
  const onZoom = (name: ZoomName): void => {
    const next = clampPpd(ZOOM[name]);
    const el = host.current;
    if (el !== null) {
      const anchorPx = (portrait ? el.clientHeight : el.clientWidth) / 2;
      pending.current = Math.max(0, anchorScroll(portrait ? el.scrollTop : el.scrollLeft, anchorPx, ppd, next));
    }
    setPpd(next);
  };
  const toggle = (v: boolean): void => {
    setPlanned(v);
    writeFlag(p.storageKey, v);
  };
  const waitsForAll = p.entries.some((e) => e.waitForAll === true);
  // The legend lists a Not-taken row only when the scene draws one (derived from the draws, so the stub a ghost replaces does not count).
  const notTaken = useMemo(() => ({
    worked: scene.draws.some((d) => (d.kind === 'bar' || d.kind === 'diamond') && d.style === 'notTaken'),
    stub: scene.draws.some((d) => d.kind === 'stub'),
  }), [scene.draws]);

  return (
    <div className={`gn-tlg ${p.className ?? ''}`.trim()} data-orientation={p.orientation}>
      <TimelineToolbar ppd={ppd} onZoom={onZoom} onToday={() => todayTo(true)} plannedVsActual={planned} onTogglePlanned={toggle} linkCount={scene.linkCount} />
      <TimelineLegend waitsForAll={waitsForAll} notTaken={notTaken} />
      <div ref={host} className="gn-tlg-scroller gn-tlg-panel" tabIndex={0} role="region" aria-label="Timeline">
        <TimelinePainter draws={scene.draws} index={index} view={view} overscan={OVERSCAN_PX} width={scene.width} height={scene.height} selectedId={p.selectedId} onPick={p.onSelect} />
      </div>
      <TimelineTray items={p.tray} total={p.trayTotal ?? p.tray.length} onOpenField={p.onOpenField} onMore={p.onMoreTray} disclosure={portrait} />
    </div>
  );
}
