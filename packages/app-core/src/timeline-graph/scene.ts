import type { StateCategory, TimelinePin, TimelineResolution, TimelineSegment } from '@gisik-nokma/domain';
import { addDays, dayNumber } from './days.js';
import type { BarStyle, Bounds, Draw, DrawBar, DrawDiamond } from './draw-types.js';
import { BAR_H, COL_PITCH, COL_W, DIAMOND, HEADING_H, KEY_PX, LANE_GAP, LONG_BAR_PX, LOOP_PAD, ROW_PITCH, keyAndPin } from './geometry.js';
import { COPY, barAria, notTakenBarTip, notTakenChip, stubTip } from './labels.js';

const STRIP_HEAD = 24;
const STUB_W = 6;
/** What packing reserves right of a stub: the key, then the `Not taken (pass n)` chip (TG-10). */
const STUB_LABEL_PX = 140;

export type SceneEntry = {
  id: string; key: string | null; title: string | null; draft: boolean; kind: 'ticket' | 'decision'; lane: string;
  segments: readonly TimelineSegment[]; pin: TimelinePin; resolution: TimelineResolution; category: StateCategory; flowId: string | null;
  waitForAll?: boolean;
  /** PS-6's sentence when the Decision's current pass was revised (the revised mark's tooltip); null/absent: no mark. */
  revised?: string | null;
  /** TG-9's per-period sentence for a reopened ticket (`passTooltip`), built by the host; null/absent: none. */
  tooltip?: string | null;
};
/** `taken` is the served `chosen` (full weight / "not chosen" / not a settled Decision); `passes` is how many passes took the label. */
export type SceneEdge = { from: string; to: string; kind: 'leads_to' | 'blocks'; label: string | null; loop: boolean; taken: boolean | null; passes?: number };
export type SceneLane = { id: string; heading: string | null };
export type SceneOptions = {
  today: string; originDay: string; spanDays: number; ppd: number; orientation: 'landscape' | 'portrait'; plannedVsActual: boolean;
  lanes: readonly SceneLane[]; selectedId: string | null;
  /** `all` (the sheet), only the edges of one flow (Home, HM-4), or none. */
  edges: 'all' | 'none' | { flowId: string };
  /** Ticket ids that stay at full strength; everything else is `dim`. `null`: nothing dims. */
  lit: ReadonlySet<string> | null;
};
/** `labelPx[i]` is what packing reserves to the right of `spans[i]` (a key outside a short bar, PK-4). */
export type PackItem = { id: string; key: string | null; lane: string; spans: { start: number; end: number }[]; labelPx: number[] };
export type Packer = (items: PackItem[], o: { ppd: number }) => { rowOf: Map<string, number>; rowCount: Map<string, number> };
export type Router = {
  /** `obstacles` are every other bar on the surface (a third bar an arrow must not cross). */
  edge(from: Bounds, to: Bounds, obstacles: readonly Bounds[], orientation: 'landscape' | 'portrait'): { d: string; label: { x: number; y: number } };
  loop(from: Bounds, to: Bounds, obstacles: readonly Bounds[], orientation: 'landscape' | 'portrait'): { d: string; label: { x: number; y: number } };
};
export type Scene = {
  draws: Draw[]; width: number; height: number; rowOf: Map<string, number>;
  laneExtent: Map<string, { start: number; size: number }>; todayPx: number; linkCount: number;
  /** The bar (or diamond) an edge anchors on, by ticket id. */
  anchors: Map<string, { first: Bounds; last: Bounds }>;
};

/**
 * TG-3: the segments drawn for this setting. A planned segment shows when the toggle is ON or its pass has no actual period yet. A Not-taken
 * ticket's stub is drawn unless the toggle is ON and its pruned plan shows as a ghost in the Pruned strip instead (D-W4-11).
 */
export function drawnSegments(e: Pick<SceneEntry, 'segments'>, plannedVsActual: boolean): TimelineSegment[] {
  const worked = new Set(e.segments.filter((s) => s.type === 'actual').map((s) => s.pass));
  const ghostShown = plannedVsActual && e.segments.some((s) => s.type === 'ghost');
  return e.segments.filter((s) => s.type === 'actual' || (s.type === 'planned' && (plannedVsActual || !worked.has(s.pass))) || (s.type === 'stub' && !ghostShown));
}

const dayX = (day: string, o: Pick<SceneOptions, 'originDay' | 'ppd'>): number => (dayNumber(day) - dayNumber(o.originDay)) * o.ppd;
const isWeekend = (n: number): boolean => (n + 3) % 7 >= 5; // 1970-01-01 was a Thursday: Monday is 0, Saturday 5, Sunday 6
const hasPinOf = (e: Pick<SceneEntry, 'pin'>): boolean => e.pin.notes + e.pin.attachments > 0;


const titleLines = (title: string | null): number => Math.min(3, Math.max(1, Math.ceil(((title ?? '').length * 6) / (COL_W - 12))));
/** A phone bar's height: the key line plus up to three title lines. */
const portraitBarH = (title: string | null): number => Math.max(BAR_H, 16 + 12 * (1 + titleLines(title)));

/**
 * PK-3: the packing footprint is the UNION of every non-ghost segment, so the toggle never changes a row. On a phone a bar grows to fit
 * its title, so its span reaches the days that height covers (the next bar in the column starts below it), and its key is always inside.
 */
function packItems(entries: readonly SceneEntry[], o: SceneOptions): PackItem[] {
  const portrait = o.orientation === 'portrait';
  return entries
    .filter((e) => e.segments.some((s) => s.type !== 'ghost'))
    .map((e) => {
      const segs = e.segments.filter((s) => s.type !== 'ghost');
      const pin = hasPinOf(e);
      const reach = portrait ? Math.ceil(portraitBarH(e.title) / o.ppd) - 1 : 0;
      return {
        id: e.id, key: e.key, lane: e.lane,
        // A Decision draws one diamond per segment, on that segment's end day, so that day is all each holds (and it has no key outside it).
        spans: segs.map((s) => {
          const start = e.kind === 'decision' ? dayNumber(s.end) : dayNumber(s.start), end = dayNumber(s.end);
          return { start, end: Math.max(end, start + reach) };
        }),
        labelPx: segs.map((s) => (portrait || e.kind === 'decision' ? 0 : s.type === 'stub' ? STUB_LABEL_PX : keyAndPin((dayNumber(s.end) - dayNumber(s.start) + 1) * o.ppd, pin).labelPx)),
      };
    });
}

export function buildScene(entries: readonly SceneEntry[], edges: readonly SceneEdge[], o: SceneOptions, pack: Packer, route: Router): Scene {
  const portrait = o.orientation === 'portrait';
  const packed = pack(packItems(entries, o), { ppd: o.ppd });
  // PK-9: pruned ghosts pack among themselves into the lane's strip, so they never touch a live row (PK-3).
  const ghostItems: PackItem[] = !o.plannedVsActual ? [] : entries.filter((e) => e.segments.some((s) => s.type === 'ghost')).map((e) => {
    const gs = e.segments.filter((s) => s.type === 'ghost');
    return { id: e.id, key: e.key, lane: e.lane, spans: gs.map((s) => ({ start: dayNumber(s.start), end: dayNumber(s.end) })), labelPx: gs.map(() => KEY_PX) };
  });
  const gpacked = pack(ghostItems, { ppd: o.ppd });
  const anyHeading = o.lanes.some((l) => l.heading !== null);
  const uPad = portrait && anyHeading ? HEADING_H : 0;

  // Lanes: stacked rows (landscape) or side-by-side columns (portrait, PK-7).
  const laneExtent = new Map<string, { start: number; size: number }>();
  let cursor = 0;
  for (const l of o.lanes) {
    const rows = packed.rowCount.get(l.id) ?? 0;
    const gRows = gpacked.rowCount.get(l.id) ?? 0;
    const size = portrait
      ? (Math.max(1, rows) + gRows) * COL_PITCH
      : (l.heading === null ? 0 : HEADING_H) + Math.max(1, rows) * ROW_PITCH + (gRows > 0 ? STRIP_HEAD + gRows * ROW_PITCH : 0);
    laneExtent.set(l.id, { start: cursor, size });
    cursor += size + LANE_GAP;
  }
  const span = o.spanDays * o.ppd;
  const width = portrait ? cursor : span;
  const height = portrait ? span + uPad : cursor;

  const place = (u0: number, u1: number, v: number, thick: number): Bounds =>
    portrait
      ? { x0: v, x1: v + COL_W, y0: u0 + uPad, y1: u0 + uPad + Math.max(u1 - u0, thick) }
      : { x0: u0, x1: u0 + Math.max(u1 - u0, 1), y0: v, y1: v + thick };
  const vOf = (laneId: string, row: number): number => {
    const ext = laneExtent.get(laneId) ?? { start: 0, size: 0 };
    const lane = o.lanes.find((l) => l.id === laneId);
    return portrait ? ext.start + row * COL_PITCH : ext.start + (lane === undefined || lane.heading === null ? 0 : HEADING_H) + row * ROW_PITCH;
  };

  const draws: Draw[] = [];
  // Weekend tint at 16 px/day and above (VP-11), then headings, today.
  if (o.ppd >= 16) {
    for (let i = 0; i < o.spanDays; i++) {
      if (isWeekend(dayNumber(o.originDay) + i)) {
        const b = portrait ? { x0: 0, x1: width, y0: i * o.ppd + uPad, y1: (i + 1) * o.ppd + uPad } : { x0: i * o.ppd, x1: (i + 1) * o.ppd, y0: 0, y1: height };
        draws.push({ kind: 'weekend', id: `we${i}`, z: 0, b });
      }
    }
  }
  for (const l of o.lanes) {
    if (l.heading === null) continue;
    const ext = laneExtent.get(l.id) as { start: number; size: number };
    draws.push({
      kind: 'heading', id: `h:${l.id}`, z: 1, sticky: true, text: l.heading,
      b: portrait ? { x0: ext.start, x1: ext.start + ext.size, y0: 0, y1: HEADING_H } : { x0: 0, x1: width, y0: ext.start, y1: ext.start + HEADING_H },
    });
  }
  for (const l of o.lanes) {
    const gRows = gpacked.rowCount.get(l.id) ?? 0;
    if (gRows === 0) continue;
    const ext = laneExtent.get(l.id) as { start: number; size: number };
    const rows = Math.max(1, packed.rowCount.get(l.id) ?? 0);
    const top = portrait ? 0 : ext.start + (l.heading === null ? 0 : HEADING_H) + rows * ROW_PITCH;
    draws.push({
      kind: 'strip', id: `strip:${l.id}`, z: 1, text: COPY.pruned,
      b: portrait ? { x0: ext.start + rows * COL_PITCH, x1: ext.start + ext.size, y0: 0, y1: HEADING_H } : { x0: 0, x1: width, y0: top, y1: top + STRIP_HEAD },
    });
  }
  const todayPx = dayX(o.today, o);
  draws.push({
    kind: 'today', id: 'today', z: 4, text: 'Today',
    b: portrait ? { x0: 0, x1: width, y0: todayPx + uPad, y1: todayPx + uPad + 2 } : { x0: todayPx, x1: todayPx + 2, y0: 0, y1: height },
  });

  const anchors = new Map<string, { first: Bounds; last: Bounds }>();
  const boxes: { ticketId: string; b: Bounds }[] = [];
  const dim = (id: string): boolean => o.lit !== null && !o.lit.has(id);
  const keyOf = (e: SceneEntry, pass: number): string | null => (e.key === null ? null : pass > 1 ? `${e.key} ↺${pass}` : e.key);
  for (const e of entries) {
    const row = packed.rowOf.get(e.id);
    if (row !== undefined) {
      const v = vOf(e.lane, row);
      const segs = [...drawnSegments(e, o.plannedVsActual)].sort((a, b) => (a.start < b.start ? -1 : 1));
      const lastActualIdx = segs.map((s) => s.type).lastIndexOf('actual');
      const hasPin = hasPinOf(e);
      const chip = notTakenChip(e.resolution); // D-W4-11: non-null only on a Not-taken ticket
      const bounds: Bounds[] = [];
      const actualBounds: Bounds[] = [];
      segs.forEach((seg, i) => {
        const u0 = dayX(seg.start, o), u1 = dayX(addDays(seg.end, 1), o);
        const isLast = i === segs.length - 1;
        if (seg.type === 'stub') {
          // TG-10: a never-started Not-taken ticket is a 6 px mark centred on its close day (6 px wide in both orientations).
          const c = (u0 + u1) / 2;
          let b = place(c - STUB_W / 2, c + STUB_W / 2, v + 2, BAR_H - 4);
          if (portrait) b = { x0: b.x0 + COL_W / 2 - STUB_W / 2, x1: b.x0 + COL_W / 2 + STUB_W / 2, y0: b.y0, y1: b.y0 + BAR_H - 4 };
          const tip = stubTip(e.key, e.title ?? '', seg.start);
          draws.push({ kind: 'stub', id: `${e.id}:s`, ticketId: e.id, z: 3, b, key: e.key, title: e.title ?? '', chip: chip ?? COPY.notTaken, dim: dim(e.id), tooltip: tip, ariaLabel: tip });
          bounds.push(b);
          return;
        }
        const nt = chip !== null && seg.type === 'actual';
        const active = !nt && seg.type === 'actual' && i === lastActualIdx && e.category === 'active' && seg.end >= o.today;
        const style: BarStyle = seg.type === 'planned' ? 'planned' : nt ? 'notTaken' : active ? 'active' : 'done';
        const mark = seg.type === 'planned' || nt ? null : active ? 'active' : 'done';
        if (e.kind === 'decision') {
          // TG-4: one diamond per drawn period, on its end day; the revised mark belongs to the last one (the current pass).
          const centre = u1 - o.ppd / 2;
          let b = place(centre - DIAMOND / 2, centre + DIAMOND / 2, v + (BAR_H - DIAMOND) / 2, DIAMOND);
          if (portrait) b = { x0: b.x0 + (COL_W - DIAMOND) / 2, x1: b.x0 + (COL_W - DIAMOND) / 2 + DIAMOND, y0: b.y0, y1: b.y0 + DIAMOND };
          const pin = isLast && hasPin ? e.pin : null;
          const d: DrawDiamond = {
            kind: 'diamond', id: `${e.id}:d${i}`, ticketId: e.id, z: 3, b, style, key: keyOf(e, seg.pass), title: e.title ?? '', mark,
            revised: isLast ? (e.revised ?? null) : null, pin, draft: e.draft, dim: dim(e.id),
            ariaLabel: barAria({ key: keyOf(e, seg.pass), title: e.title, draft: e.draft, style, pass: seg.pass, pin, chip: null }),
          };
          draws.push(d);
          bounds.push(b);
          boxes.push({ ticketId: e.id, b });
          return;
        }
        let b = place(u0, u1, v, BAR_H);
        const widthPx = portrait ? COL_W : b.x1 - b.x0;
        const kp = keyAndPin(widthPx, isLast && hasPin);
        if (portrait) b = { ...b, y1: Math.max(b.y1, b.y0 + portraitBarH(e.title)) }; // grows to fit the key and up to 3 title lines
        const pin = isLast && hasPin ? e.pin : null;
        const summary = seg.earlier !== undefined ? `+${seg.earlier} earlier` : null; // TG-9: the passes beyond the 8 most recent
        const barChip = summary ?? (isLast ? chip : null);
        const bar: DrawBar = {
          kind: 'bar', id: `${e.id}:${seg.type[0]}${seg.pass}:${i}`, ticketId: e.id, z: seg.type === 'planned' ? 2 : 3, b, style,
          key: keyOf(e, seg.pass), title: e.title ?? '', long: portrait || widthPx >= LONG_BAR_PX, mark, passRank: Math.min(2, Math.max(0, seg.pass - 1)) as 0 | 1 | 2,
          pass: seg.pass, pin, chip: barChip, draft: e.draft, labelPx: portrait ? 0 : kp.labelPx, keyOutside: portrait ? false : kp.keyOutside,
          pinAt: portrait && pin !== null ? 'inside' : kp.pinAt, dim: dim(e.id),
          tooltip: nt ? notTakenBarTip(keyOf(e, seg.pass), e.title ?? '', seg.start, seg.end, chip as string) : (e.tooltip ?? null),
          ariaLabel: barAria({ key: keyOf(e, seg.pass), title: e.title, draft: e.draft, style, pass: seg.pass, pin, chip: barChip }),
        };
        draws.push(bar);
        bounds.push(b);
        boxes.push({ ticketId: e.id, b });
        if (seg.type === 'actual') actualBounds.push(b);
      });
      // TG-9: a 1 px dashed connector at mid-height across the gap between consecutive work periods.
      const acts = [...actualBounds].sort((a, b) => (portrait ? a.y0 - b.y0 : a.x0 - b.x0));
      acts.slice(1).forEach((next, k) => {
        const prev = acts[k] as Bounds;
        draws.push(portrait
          ? { kind: 'connector', id: `${e.id}:c${k}`, ticketId: e.id, z: 2, dashed: true, b: { x0: prev.x0 + COL_W / 2, x1: prev.x0 + COL_W / 2 + 1, y0: prev.y1, y1: next.y0 } }
          : { kind: 'connector', id: `${e.id}:c${k}`, ticketId: e.id, z: 2, dashed: true, b: { x0: prev.x1, x1: next.x0, y0: prev.y0 + BAR_H / 2, y1: prev.y0 + BAR_H / 2 + 1 } });
      });
      if (bounds.length > 0) {
        // `first` is the earliest-starting bar (an arrow enters its start), `last` the latest-ending (an arrow leaves its end)
        const byStart = [...bounds].sort((a, b) => (portrait ? a.y0 - b.y0 : a.x0 - b.x0));
        const byEnd = [...bounds].sort((a, b) => (portrait ? a.y1 - b.y1 : a.x1 - b.x1));
        anchors.set(e.id, { first: byStart[0] as Bounds, last: byEnd[byEnd.length - 1] as Bounds });
      }
    }
    // PK-9: ghosts live in the lane's strip, with no anchors (no arrows) and no part in any live row.
    const grow = gpacked.rowOf.get(e.id);
    if (grow !== undefined) {
      const ext = laneExtent.get(e.lane) as { start: number; size: number };
      const lane = o.lanes.find((l) => l.id === e.lane);
      const rows = Math.max(1, packed.rowCount.get(e.lane) ?? 0);
      const gv = portrait ? ext.start + (rows + grow) * COL_PITCH : ext.start + (lane === undefined || lane.heading === null ? 0 : HEADING_H) + rows * ROW_PITCH + STRIP_HEAD + grow * ROW_PITCH;
      e.segments.filter((s) => s.type === 'ghost').forEach((seg, gi) => {
        const b = place(dayX(seg.start, o), dayX(addDays(seg.end, 1), o), gv, BAR_H);
        draws.push({
          kind: 'bar', id: `${e.id}:g${seg.pass}:${gi}`, ticketId: e.id, z: 2, b, style: 'ghost', key: e.key, title: e.title ?? '', long: false, mark: null, passRank: 0,
          pass: seg.pass, pin: null, chip: COPY.ghost, draft: e.draft, labelPx: KEY_PX, keyOutside: false, pinAt: null, dim: dim(e.id), tooltip: notTakenChip(e.resolution),
          ariaLabel: barAria({ key: e.key, title: e.title, draft: e.draft, style: 'ghost', pass: seg.pass, pin: null, chip: COPY.ghost }),
        });
      });
    }
  }

  const flowOf = new Map(entries.map((e) => [e.id, e.flowId]));
  let linkCount = 0;
  if (o.edges !== 'none') {
    for (const ed of edges) {
      const from = anchors.get(ed.from), to = anchors.get(ed.to);
      if (from === undefined || to === undefined) continue;
      if (o.edges !== 'all' && (flowOf.get(ed.from) !== o.edges.flowId || flowOf.get(ed.to) !== o.edges.flowId)) continue;
      const obstacles = boxes.filter((x) => x.ticketId !== ed.from && x.ticketId !== ed.to).map((x) => x.b);
      const r = ed.loop ? route.loop(from.last, to.first, obstacles, o.orientation) : route.edge(from.last, to.first, obstacles, o.orientation);
      const pad = ed.loop ? LOOP_PAD : 8;
      const b: Bounds = {
        x0: Math.min(from.last.x0, to.first.x0) - pad, x1: Math.max(from.last.x1, to.first.x1) + pad,
        y0: Math.min(from.last.y0, to.first.y0) - pad, y1: Math.max(from.last.y1, to.first.y1) + pad,
      };
      const text = ed.label === null ? null : `${ed.label}${ed.loop && (ed.passes ?? 0) > 1 ? ` ↺ ${ed.passes}` : ''}`;
      draws.push({
        kind: 'edge', id: `${ed.from}>${ed.to}:${ed.kind}`, z: 5, b, from: ed.from, to: ed.to, d: r.d, edgeKind: ed.kind, loop: ed.loop, taken: ed.taken,
        label: text === null ? null : { x: r.label.x, y: r.label.y, text }, dim: dim(ed.from) || dim(ed.to),
      });
      linkCount += 1;
    }
  }
  return { draws, width, height, rowOf: packed.rowOf, laneExtent, todayPx, linkCount, anchors };
}

/** The earliest day to draw from and how many days to span, for a set of entries (the sheet derives them; Home passes its own). */
export function extentOf(entries: readonly SceneEntry[], today: string): { originDay: string; spanDays: number } {
  let lo = dayNumber(today), hi = dayNumber(today);
  for (const e of entries) for (const s of e.segments) { lo = Math.min(lo, dayNumber(s.start)); hi = Math.max(hi, dayNumber(s.end)); }
  const origin = addDays(today, lo - dayNumber(today) - 3);
  return { originDay: origin, spanDays: hi - lo + 12 };
}
