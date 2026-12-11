import { istDayOf, segmentsFor, type FlowRead, type TimelineTrayItem } from '@gisik-nokma/domain';
import { dayLabel, passTooltip, revisedSentence, revisionOf } from './labels.js';
import type { SceneEdge, SceneEntry } from './scene.js';

type StorageLike = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const defaultStorage = (): StorageLike | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};
/** TG-3: remembered per browser; a blocked store (private window, site data off) gives `false` and a write that does nothing. */
export function readFlag(key: string, storage: StorageLike | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(key) === '1';
  } catch {
    return false;
  }
}
export function writeFlag(key: string, value: boolean, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(key, value ? '1' : '0');
  } catch {
    /* blocked store: the setting lasts for this page only */
  }
}

type Node = FlowRead['nodes'][number];

/**
 * The stub day of a never-started Not-taken node in the sheet view (D-W4-11). Part 3's `FlowNodeRead` carries no close time, so it is the day
 * the closing Decision's pass was chosen (its latest revision when revised): the settle that closed it ran then (PS-5). `null` when the Decision
 * is not in the viewer's flow, and then no stub is drawn (the index path uses the close itself).
 */
export function notTakenDay(n: Pick<Node, 'resolution' | 'periods'>, byId: ReadonlyMap<string, Pick<Node, 'passes'>>): string | null {
  if (n.resolution === null || n.periods.length > 0 || n.resolution.decisionTicketId === null) return null;
  const rec = byId.get(n.resolution.decisionTicketId)?.passes.find((p) => p.pass === n.resolution?.pass);
  if (rec === undefined) return null;
  const last = rec.revisions[rec.revisions.length - 1];
  return istDayOf(last === undefined ? rec.at : last.at);
}

/**
 * TG-9's `causes[pass]`: the loop edge `D -> node` labelled `L` that was taken reopened the node when the Decision's pass `k` chose `L`;
 * the work that followed is pass `k + 1`. The sentence is the part after "Reopened by".
 */
function reopenCauses(flow: FlowRead, byId: ReadonlyMap<string, Node>, nodeId: string): Record<number, string> {
  const causes: Record<number, string> = {};
  for (const e of flow.edges) {
    if (e.to !== nodeId || !e.loop || e.label === null || e.taken === 0) continue;
    const d = byId.get(e.from);
    if (d === undefined || d.key === null) continue;
    for (const rec of d.passes) if (e.takenPasses.includes(rec.pass)) causes[rec.pass + 1] = `${d.key} (${e.label}), ${dayLabel(istDayOf(rec.at))}`;
  }
  return causes;
}

/**
 * A sheet's flow as scene inputs. Periods and planned intervals arrive as IST days (Part 3); `segmentsFor` is the same function the index uses.
 * `nameOf` turns a user id into the name the revised mark prints; it defaults to none, and the sentence then leaves "by ..." out.
 */
export function fromFlowRead(flow: FlowRead, today: string, nameOf: (userId: string) => string | null = () => null): { entries: SceneEntry[]; edges: SceneEdge[]; tray: TimelineTrayItem[] } {
  const byId = new Map(flow.nodes.map((n) => [n.id, n]));
  const entries: SceneEntry[] = [];
  const tray: TimelineTrayItem[] = [];
  for (const n of flow.nodes) {
    const segments = segmentsFor({ periods: n.periods, planned: n.planned, notTaken: n.resolution, closedDay: notTakenDay(n, byId), today });
    const rev = revisionOf(n.passes);
    if (segments.length > 0) {
      entries.push({
        id: n.id, key: n.key, title: n.title, draft: n.draft, kind: n.kind, lane: 'flow', segments,
        pin: n.pin, resolution: n.resolution, category: n.state.category, flowId: flow.flowId, waitForAll: n.waitForAll,
        revised: n.kind === 'decision' ? (rev === null ? null : revisedSentence(rev, nameOf(rev.by))) : null,
        tooltip: n.periods.length > 1 || n.round > 1 ? passTooltip(n.periods, reopenCauses(flow, byId, n.id)) : null,
      });
    } else if (n.tray !== null && n.resolution === null) {
      const via = flow.edges
        .filter((e) => e.to === n.id && e.label !== null && byId.get(e.from)?.kind === 'decision')
        .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))[0];
      const d = via === undefined ? undefined : byId.get(via.from);
      tray.push({
        id: n.id, workspaceId: '', projectId: n.projectId, key: n.key, title: n.title, draft: n.draft, reason: n.tray,
        reachedBy: d === undefined || via === undefined ? null : { decisionTicketId: d.id, decisionKey: d.key, decisionTitle: d.title, outcome: via.label as string },
      });
    }
  }
  const edges: SceneEdge[] = flow.edges.map((e) => ({ from: e.from, to: e.to, kind: e.kind, label: e.label, loop: e.loop, taken: e.chosen, passes: e.taken }));
  return { entries, edges, tray };
}
