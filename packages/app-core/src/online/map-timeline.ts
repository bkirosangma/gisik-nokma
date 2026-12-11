import {
  IST_DAY_REGEX, stateCategorySchema,
  type HomeSummaryResponse,
  type TimelineChunkResponse,
  type TimelineEntry,
  type TimelineFlow,
  type TimelineFlowNode,
  type TimelineIndexResponse,
  type TimelineResolution,
  type TimelineSegment,
  type TimelineTrayItem,
  type TimelineTrayResponse,
} from '@gisik-nokma/domain';
import { MappingError, asArray, asNumber, asRecord, asString, asStringOrNull } from '../wire-readers.js';

const SEGMENT_TYPES = ['actual', 'planned', 'ghost', 'stub'] as const;
const CATEGORIES = stateCategorySchema.options; // the domain's category enum, relayed and never read for meaning (29.150)
const SUMMARY_KEYS = ['tickets', 'open', 'pastDue', 'dueSoon', 'members', 'notes'] as const;

function oneOf<T extends string>(value: unknown, allowed: readonly T[], path: string): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) throw new MappingError(path, `one of ${allowed.join('/')}`);
  return value as T;
}
const day = (v: unknown, path: string): string => {
  const s = asString(v, path);
  if (!IST_DAY_REGEX.test(s)) throw new MappingError(path, 'a YYYY-MM-DD day');
  return s;
};
function segment(raw: unknown, path: string): TimelineSegment {
  const r = asRecord(raw, path);
  const out: TimelineSegment = { start: day(r['start'], `${path}.start`), end: day(r['end'], `${path}.end`), pass: asNumber(r['pass'], `${path}.pass`), type: oneOf(r['type'], SEGMENT_TYPES, `${path}.type`) };
  return typeof r['earlier'] === 'number' ? { ...out, earlier: r['earlier'] } : out;
}
/**
 * The resolution AS SERVED (`TimelineResolution`): a Decision this viewer cannot see arrives with `decisionTicketId: null` and NO `outcome` key
 * (a hidden Decision's outcome is its authored branch name). The mapper keeps that absence: it never invents an outcome.
 */
function resolution(raw: unknown, path: string): TimelineResolution {
  if (raw === null) return null;
  const x = asRecord(raw, path);
  oneOf(x['kind'], ['not-taken'] as const, `${path}.kind`);
  const pass = asNumber(x['pass'], `${path}.pass`);
  const decisionTicketId = asStringOrNull(x, 'decisionTicketId', path);
  return Object.prototype.hasOwnProperty.call(x, 'outcome')
    ? { kind: 'not-taken', decisionTicketId, outcome: asString(x['outcome'], `${path}.outcome`), pass }
    : { kind: 'not-taken', decisionTicketId, pass };
}
function entry(raw: unknown, path: string): TimelineEntry {
  const r = asRecord(raw, path);
  const pin = asRecord(r['pin'], `${path}.pin`); // a boolean pin is the old shape: refuse it (D-W4-2)
  return {
    id: asString(r['id'], `${path}.id`),
    workspaceId: asString(r['workspaceId'], `${path}.workspaceId`),
    key: asStringOrNull(r, 'key', path),
    draft: r['draft'] === true,
    kind: oneOf(r['kind'], ['ticket', 'decision'] as const, `${path}.kind`),
    lane: asString(r['lane'], `${path}.lane`),
    segments: asArray(r['segments'], `${path}.segments`).map((s, i) => segment(s, `${path}.segments[${i}]`)),
    pin: { notes: asNumber(pin['notes'], `${path}.pin.notes`), attachments: asNumber(pin['attachments'], `${path}.pin.attachments`) },
    resolution: resolution(r['resolution'], `${path}.resolution`),
    category: oneOf(r['category'], CATEGORIES, `${path}.category`),
    flowId: asStringOrNull(r, 'flowId', path),
  };
}
function flow(raw: unknown, path: string): TimelineFlow {
  const r = asRecord(raw, path);
  const nodes = asArray(r['nodes'], `${path}.nodes`).map((n, i) => {
    const o = asRecord(n, `${path}.nodes[${i}]`);
    asString(o['id'], `${path}.nodes[${i}].id`);
    // the plan inputs are Part 2's `FlowNode` (made by `flowNodeOf` on the server): its own tests own the field shapes; only the served resolution is re-read here
    return { ...o, notTaken: resolution(o['notTaken'] ?? null, `${path}.nodes[${i}].notTaken`) } as unknown as TimelineFlowNode;
  });
  const edges = asArray(r['edges'], `${path}.edges`).map((e, i) => {
    const o = asRecord(e, `${path}.edges[${i}]`);
    return {
      from: asString(o['from'], `${path}.edges[${i}].from`),
      to: asString(o['to'], `${path}.edges[${i}].to`),
      kind: oneOf(o['kind'], ['leads_to', 'blocks'] as const, `${path}.edges[${i}].kind`),
      label: asStringOrNull(o, 'label', `${path}.edges[${i}]`),
    };
  });
  return { id: asString(r['id'], `${path}.id`), workspaceId: asString(r['workspaceId'], `${path}.workspaceId`), truncated: r['truncated'] === true, nodes, edges };
}

/** `asOf`: workspace id to its stream head (D-W4-23). A missing or non-numeric entry is a MappingError, never a guessed 0 (a 0 would claim the data is older than every event). */
const seqMap = (raw: unknown, path: string): Record<string, number> =>
  Object.fromEntries(Object.entries(asRecord(raw, path)).map(([k, v]) => [k, asNumber(v, `${path}.${k}`)]));

export function mapTimelineIndex(raw: unknown): TimelineIndexResponse | null {
  if (raw === null) return null;
  const r = asRecord(raw, 'timelineIndex');
  const tr = r['truncated'];
  return {
    today: day(r['today'], 'timelineIndex.today'),
    asOf: seqMap(r['asOf'], 'timelineIndex.asOf'),
    items: asArray(r['items'], 'timelineIndex.items').map((e, i) => entry(e, `timelineIndex.items[${i}]`)),
    flows: asArray(r['flows'], 'timelineIndex.flows').map((f, i) => flow(f, `timelineIndex.flows[${i}]`)),
    tray: { count: asNumber(asRecord(r['tray'], 'timelineIndex.tray')['count'], 'timelineIndex.tray.count') },
    truncated:
      tr === null || tr === undefined
        ? null
        : (() => {
            const t = asRecord(tr, 'timelineIndex.truncated');
            return { dropped: asNumber(t['dropped'], 'timelineIndex.truncated.dropped'), before: day(t['before'], 'timelineIndex.truncated.before') };
          })(),
  };
}
export function mapTimelineChunk(raw: unknown): TimelineChunkResponse | null {
  if (raw === null) return null;
  const r = asRecord(raw, 'timelineChunk');
  return {
    items: asArray(r['items'], 'timelineChunk.items').map((d, i) => {
      const o = asRecord(d, `timelineChunk.items[${i}]`);
      asString(o['id'], `timelineChunk.items[${i}].id`);
      asString(o['title'], `timelineChunk.items[${i}].title`);
      return o as unknown as TimelineChunkResponse['items'][number];
    }),
    nextCursor: asStringOrNull(r, 'nextCursor', 'timelineChunk'),
  };
}
export function mapTimelineTray(raw: unknown): TimelineTrayResponse | null {
  if (raw === null) return null;
  const r = asRecord(raw, 'timelineTray');
  return {
    items: asArray(r['items'], 'timelineTray.items').map((t, i): TimelineTrayItem => {
      const p = `timelineTray.items[${i}]`;
      const o = asRecord(t, p);
      const rb = o['reachedBy'];
      return {
        id: asString(o['id'], `${p}.id`),
        workspaceId: asString(o['workspaceId'], `${p}.workspaceId`),
        projectId: asString(o['projectId'], `${p}.projectId`),
        key: asStringOrNull(o, 'key', p),
        title: asString(o['title'], `${p}.title`),
        draft: o['draft'] === true,
        reason: oneOf(o['reason'], ['no-dates', 'no-estimate', 'start-after-due'] as const, `${p}.reason`),
        reachedBy:
          rb === null || rb === undefined
            ? null
            : (() => {
                const x = asRecord(rb, `${p}.reachedBy`);
                return {
                  decisionTicketId: asString(x['decisionTicketId'], `${p}.reachedBy.decisionTicketId`),
                  decisionKey: asStringOrNull(x, 'decisionKey', `${p}.reachedBy`),
                  decisionTitle: asString(x['decisionTitle'], `${p}.reachedBy.decisionTitle`),
                  outcome: asString(x['outcome'], `${p}.reachedBy.outcome`),
                };
              })(),
      };
    }),
    nextCursor: asStringOrNull(r, 'nextCursor', 'timelineTray'),
  };
}
export function mapHomeSummary(raw: unknown): HomeSummaryResponse | null {
  if (raw === null) return null;
  const r = asRecord(raw, 'homeSummary');
  const c = asRecord(r['counts'], 'homeSummary.counts');
  const ids = asRecord(r['ids'], 'homeSummary.ids');
  const list = (k: string): string[] => asArray(ids[k], `homeSummary.ids.${k}`).map((x, i) => asString(x, `homeSummary.ids.${k}[${i}]`));
  const days = asRecord(r['dueSoonDays'], 'homeSummary.dueSoonDays');
  return {
    generatedAt: asString(r['generatedAt'], 'homeSummary.generatedAt'),
    asOf: seqMap(r['asOf'], 'homeSummary.asOf'),
    workspaceIds: asArray(r['workspaceIds'], 'homeSummary.workspaceIds').map((x, i) => asString(x, `homeSummary.workspaceIds[${i}]`)),
    dueSoonDays: Object.fromEntries(Object.entries(days).map(([k, v]) => [k, asNumber(v, `homeSummary.dueSoonDays.${k}`)])),
    counts: {
      tickets: asNumber(c['tickets'], 'homeSummary.counts.tickets'),
      open: asNumber(c['open'], 'homeSummary.counts.open'),
      pastDue: asNumber(c['pastDue'], 'homeSummary.counts.pastDue'),
      dueSoon: asNumber(c['dueSoon'], 'homeSummary.counts.dueSoon'),
      members: c['members'] === null ? null : asNumber(c['members'], 'homeSummary.counts.members'),
      notes: asNumber(c['notes'], 'homeSummary.counts.notes'),
    },
    ids: Object.fromEntries(SUMMARY_KEYS.map((k) => [k, list(k)])) as HomeSummaryResponse['ids'],
  };
}
