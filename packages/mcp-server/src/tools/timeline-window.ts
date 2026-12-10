import type { Session } from '../session.js';
import {
  TIMELINE_CHUNK_PATH, TIMELINE_INDEX_PATH, TIMELINE_TRAY_PATH, parseWire, timelineChunkSchema, timelineIndexSchema, timelineQuery, timelineTraySchema, type TimelineScope,
} from './flow-seams.js';
import { readOrNotFound } from './reads.js';

export const CHUNK_DAYS = 28; // the app's paging unit (spec §4, Terms)
export const MAX_WINDOW_DAYS = 180;
const MAX_CHUNK_PAGES = 40; // a safety stop on a runaway cursor, not a product limit
const DAY_MS = 86_400_000;
const ms = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

export const isIsoDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(ms(s)).toISOString().slice(0, 10) === s;
export const addDays = (iso: string, n: number): string => new Date(ms(iso) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string): number => Math.round((ms(b) - ms(a)) / DAY_MS);
/** The Monday on or before `iso` (the app's `mondayOnOrBefore`, `claims/dates.ts:93`). */
export const mondayOnOrBefore = (iso: string): string => addDays(iso, -((new Date(ms(iso)).getUTCDay() + 6) % 7));
/** The Mondays of the 28-day chunks that cover `[from, to]`. */
export function chunkStarts(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = mondayOnOrBefore(from); d <= to; d = addDays(d, CHUNK_DAYS)) out.push(d);
  return out;
}

const splitKey = (key: string): [string, number] => {
  const m = /^(.*)-(\d+)$/.exec(key);
  return m === null ? [key, 0] : [m[1]!, Number(m[2])];
};
/** Natural key order (`GN-9` before `GN-10`); a missing key (a draft) sorts after every key (PK-1). */
export function compareKeys(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const [pa, na] = splitKey(a);
  const [pb, nb] = splitKey(b);
  return pa === pb ? na - nb : pa < pb ? -1 : 1;
}

export type TimelineAnswer = {
  today: string; from: string; to: string;
  items: Array<Record<string, unknown> & { id: string }>;
  flows: Array<{ id: string; nodes: string[]; edges: Array<{ kind: string; from: string; to: string }> }>;
  trayCount: number; tray?: Array<{ id: string; key: string | null; title: string; reason: string }>;
  truncated: boolean; nextCursor: string | null;
};

export const windowError = (from: string, to: string): string | null => {
  if (to < from) return 'to must not be before from.';
  const days = daysBetween(from, to) + 1;
  return days > MAX_WINDOW_DAYS ? `the window is ${days} days; get_timeline reads at most ${MAX_WINDOW_DAYS} days at a time. Narrow from and to, or call again for the next window.` : null;
};

/**
 * One window of the timeline, assembled from Part 4's three reads. The INDEX is the authority for segments (it covers the
 * whole scope, so rows never depend on what was fetched); the CHUNKS add title, state and basis for the window; the TRAY is
 * one page, on request. Stateless: every call re-reads, and the cursor is an offset into the sorted list.
 */
export async function readTimeline(
  session: Session,
  scope: TimelineScope,
  opts: { from?: string | undefined; to?: string | undefined; includeTray: boolean; limit: number; cursor?: string | undefined },
): Promise<TimelineAnswer> {
  const index = parseWire(timelineIndexSchema, await readOrNotFound(session, `${TIMELINE_INDEX_PATH}?${timelineQuery(scope)}`, 'workspace'), 'timeline index');
  const from = opts.from ?? addDays(index.today, -14);
  const to = opts.to ?? addDays(index.today, 60);
  const bad = windowError(from, to);
  if (bad !== null) throw new Error(bad);

  const details = new Map<string, { title: string; stateId: string; stateName: string; basis: string | null }>();
  let truncated = index.truncated !== null;
  let pages = 0;
  for (const start of chunkStarts(from, to)) {
    let cursor: string | undefined;
    do {
      if (pages++ >= MAX_CHUNK_PAGES) { truncated = true; break; }
      const query = timelineQuery(scope, { from: start, to: addDays(start, CHUNK_DAYS - 1), ...(cursor === undefined ? {} : { cursor }) });
      const chunk = parseWire(timelineChunkSchema, await readOrNotFound(session, `${TIMELINE_CHUNK_PATH}?${query}`, 'workspace'), 'timeline chunk');
      for (const d of chunk.items) details.set(d.id, d);
      cursor = chunk.nextCursor ?? undefined;
    } while (cursor !== undefined);
  }

  const firstStart = (segments: Array<{ start: string }>): string => segments.reduce((min, s) => (s.start < min ? s.start : min), '9999-12-31');
  const inWindow = index.items
    .filter((e) => e.segments.some((s) => s.start <= to && s.end >= from))
    .sort((a, b) => firstStart(a.segments).localeCompare(firstStart(b.segments)) || compareKeys(a.key, b.key) || a.id.localeCompare(b.id));

  const offset = opts.cursor === undefined ? 0 : Number(opts.cursor);
  if (opts.cursor !== undefined && (!/^\d+$/.test(opts.cursor) || offset > inWindow.length)) throw new Error('cursor is not one this tool gave out');
  const slice = inWindow.slice(offset, offset + opts.limit);

  const seen = new Set<string>([...index.items.map((e) => e.id), ...index.flows.flatMap((f) => f.nodes.map((n) => n.id))]);
  const known = (id: string | null): string | null => (id !== null && seen.has(id) ? id : null);
  const items = slice.map((e) => {
    const d = details.get(e.id);
    return {
      id: e.id, key: e.key, draft: e.draft, title: d?.title ?? null, kind: e.kind, lane: e.lane, segments: e.segments, pin: e.pin,
      resolution: e.resolution === null ? null : { ...e.resolution, decisionTicketId: known(e.resolution.decisionTicketId) },
      basis: d?.basis ?? null, state: d === undefined ? null : { id: d.stateId, name: d.stateName, category: e.category }, flowId: e.flowId,
    };
  });
  const flowIds = new Set(items.map((i) => i.flowId).filter((f): f is string => f !== null));
  const flows = index.flows.filter((f) => flowIds.has(f.id)).map((f) => {
    const ids = new Set(f.nodes.map((n) => n.id));
    return { id: f.id, nodes: f.nodes.map((n) => n.id), edges: f.edges.filter((e) => ids.has(e.from) && ids.has(e.to)) };
  });

  const answer: TimelineAnswer = {
    today: index.today, from, to, items, flows, trayCount: index.tray.count, truncated,
    nextCursor: offset + opts.limit < inWindow.length ? String(offset + opts.limit) : null,
  };
  if (opts.includeTray) {
    answer.tray = parseWire(timelineTraySchema, await readOrNotFound(session, `${TIMELINE_TRAY_PATH}?${timelineQuery(scope)}`, 'workspace'), 'timeline tray').items;
  }
  return answer;
}