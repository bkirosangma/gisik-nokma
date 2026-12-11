'use client';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { analyzeFlow, edgeKey, type HomeNumberKey, type HomeSummaryResponse, type TimelineEntry, type TimelineFlow } from '@gisik-nokma/domain';
import type { DataSource, WorkspaceRef } from '@gisik-nokma/app-core';
import {
  COPY,
  TimelineGraph,
  dayLabel,
  revisedSentence,
  revisionOf,
  useTimelineScope,
  type SceneEdge,
  type SceneEntry,
  type SceneLane,
  type ScopeArg,
} from '@gisik-nokma/app-core/timeline-graph';
import { Button, Skeleton, SkeletonRegion } from '@gisik-nokma/ui';
import { timelineNote } from './home-timeline-note.js';

/** The numbers whose ids are tickets: Members and Notes light nothing on the timeline (D-W4-18). */
const TICKET_KEYS: readonly HomeNumberKey[] = ['tickets', 'open', 'pastDue', 'dueSoon'];
const earliest = (e: TimelineEntry): string | null =>
  e.segments
    .filter((s) => s.type !== 'ghost')
    .map((s) => s.start)
    .sort()[0] ?? null;

/** Every non-truncated flow's edges; the ones Part 2's analysis marks as back edges are the loops (TG-12). */
function edgesOf(flows: readonly TimelineFlow[]): SceneEdge[] {
  return flows
    .filter((f) => !f.truncated)
    .flatMap((f) => {
      const back = analyzeFlow(
        f.nodes,
        f.edges.filter((e) => e.kind === 'leads_to').map(({ from, to, label }) => ({ sourceId: from, targetId: to, label })),
      ).backEdges;
      return f.edges.map((e) => ({ from: e.from, to: e.to, kind: e.kind, label: e.label, loop: back.has(edgeKey({ sourceId: e.from, targetId: e.to })), taken: null }));
    });
}

export type HomeTimelineTarget = { ticketId: string; workspaceId: string; projectId: string };
export type HomeTimelineProps = {
  source: DataSource;
  scope: ScopeArg;
  summary: HomeSummaryResponse | null;
  pressed: HomeNumberKey | null;
  dueSoonDays: number | null;
  workspaces: readonly WorkspaceRef[];
  today: string;
  orientation: 'landscape' | 'portrait';
  onOpenTicket: (target: HomeTimelineTarget, field?: 'dates' | 'estimate') => void;
  /** The note under the numbers is rendered by the parent from this string. */
  onNote: (text: string) => void;
};

/**
 * Home's Timeline view (WTG Part 4 T7; HM-2 to HM-7): every project of the scope as a lane, a pressed number lights its tickets and glides to the
 * earliest drawn one, a clicked bar shows its flow's arrows. The six numbers come from ONE `getHomeSummary` (`useHomeSummary`); panning loads chunks only.
 */
export function HomeTimeline(p: HomeTimelineProps): ReactElement {
  const t = useTimelineScope(p.source, p.scope);
  const [selected, setSelected] = useState<string | null>(null);
  const [visible, setVisible] = useState<{ from: string; to: string } | null>(null);
  const [glide, setGlide] = useState<{ day: string; nonce: number } | null>(null);
  const counter = useRef(0);
  const items = t.cache.items;

  const entries: SceneEntry[] = useMemo(
    () =>
      items.map((e) => {
        const d = t.cache.detail(e.id);
        const rev = d === undefined ? null : revisionOf(d.passes);
        return { ...e, title: d?.title ?? null, waitForAll: d?.waitForAll ?? false, revised: rev === null ? null : revisedSentence(rev, null) };
      }),
    [items, t.version], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const edges = useMemo(() => edgesOf(t.cache.flows), [t.cache.flows, t.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const lanes: SceneLane[] = useMemo(() => {
    const many = p.scope.workspaceIds.length > 1;
    const used = new Set(items.map((e) => e.lane));
    return p.workspaces
      .filter((w) => p.scope.workspaceIds.includes(w.id))
      .flatMap((w) => w.projects.filter((pr) => used.has(pr.id)).map((pr) => ({ id: pr.id, heading: many ? `${w.name} / ${pr.name}` : pr.name })));
  }, [items, p.workspaces, p.scope.workspaceIds]);

  const litTickets = useMemo(
    () => (p.pressed !== null && TICKET_KEYS.includes(p.pressed) && p.summary !== null ? new Set(p.summary.ids[p.pressed]) : null),
    [p.pressed, p.summary],
  );
  const drawnLit = useMemo(
    () => (litTickets === null ? [] : items.filter((e) => litTickets.has(e.id) && e.segments.some((s) => s.type !== 'ghost'))),
    [litTickets, items],
  );
  const total = p.pressed === null || p.summary === null ? 0 : (p.summary.counts[p.pressed] ?? 0);

  // The note follows the render; the glide follows the PRESS (a reload that re-renders must not re-scroll).
  const noteText = p.pressed === null ? '' : timelineNote({ key: p.pressed, total, lit: drawnLit.length, dueSoonDays: p.dueSoonDays });
  const onNote = useRef(p.onNote);
  onNote.current = p.onNote;
  useEffect(() => {
    onNote.current(noteText);
  }, [noteText]);
  const lastPressed = useRef<HomeNumberKey | null>(null);
  useEffect(() => {
    if (p.pressed === lastPressed.current) return;
    lastPressed.current = p.pressed;
    if (p.pressed === null || drawnLit.length === 0) return; // nothing drawn: the surface does not move
    const first = drawnLit.map(earliest).filter((d): d is string => d !== null).sort()[0];
    if (first !== undefined) setGlide({ day: first, nonce: ++counter.current });
  }, [p.pressed, drawnLit]);

  const flowOf = selected === null ? null : (items.find((e) => e.id === selected)?.flowId ?? null);
  const flowMembers = useMemo(() => (flowOf === null ? null : new Set(items.filter((e) => e.flowId === flowOf).map((e) => e.id))), [flowOf, items]);
  const lit = litTickets ?? flowMembers;
  const dimKind = litTickets !== null ? 'lit' : 'flow';

  const inView = visible === null || items.some((e) => e.segments.some((s) => s.type !== 'ghost' && s.start <= visible.to && s.end >= visible.from));
  const jump = (dir: 'next' | 'previous'): void => {
    if (visible === null) return;
    const days = items
      .flatMap((e) => e.segments.filter((s) => s.type !== 'ghost').map((s) => (dir === 'next' ? s.start : s.end)))
      .filter((d) => (dir === 'next' ? d > visible.to : d < visible.from))
      .sort();
    const day = dir === 'next' ? days[0] : days[days.length - 1];
    if (day !== undefined) setGlide({ day, nonce: ++counter.current });
  };
  const open = (ticketId: string, field?: 'dates' | 'estimate'): void => {
    const e = items.find((x) => x.id === ticketId);
    const tray = t.cache.trayItems.find((x) => x.id === ticketId);
    const target = e !== undefined ? { ticketId, workspaceId: e.workspaceId, projectId: e.lane } : tray !== undefined ? { ticketId, workspaceId: tray.workspaceId, projectId: tray.projectId } : null;
    if (target !== null) p.onOpenTicket(target, field);
  };

  if (t.status === 'loading' && items.length === 0) {
    return (
      <SkeletonRegion label="Loading the timeline" className="gn-home__tl-skeleton">
        {[0, 1, 2].map((l) => (
          <div key={l} className="gn-home__tl-skel-lane">
            <Skeleton width="8rem" height="34px" />
            {[0, 1, 2, 3].map((b) => (
              <Skeleton key={b} width={`${3 + ((l + b) % 3)}rem`} height="28px" />
            ))}
          </div>
        ))}
      </SkeletonRegion>
    );
  }
  // Nothing scheduled: the sentence, with how many have no dates yet. When some do, the graph still mounts under it, for its tray's Add dates.
  const nothing = t.status === 'empty' || (t.status === 'ready' && items.length === 0);
  const emptyNote = (
    <p className="gn-home__tl-empty" role="status">
      {COPY.empty}
      {t.cache.trayCount > 0 ? ` (${t.cache.trayCount} not on the timeline yet)` : ''}
    </p>
  );
  if (nothing && t.cache.trayCount === 0) return emptyNote;
  return (
    <div className="gn-home__tl">
      {nothing ? emptyNote : null}
      {t.status === 'error' && (
        <div className="gn-home__refusal" role="alert">
          <p>{COPY.error}</p>
          <Button onClick={t.reload}>{COPY.retry}</Button>
        </div>
      )}
      {t.cache.truncated !== null && (
        <p className="gn-home__tl-cut">{`Older work isn't drawn: ${t.cache.truncated.dropped} items before ${dayLabel(t.cache.truncated.before)}`}</p>
      )}
      {!inView && items.length > 0 && (
        <div className="gn-home__tl-pill" role="status">
          <span>Nothing in view</span>
          <Button onClick={() => jump('next')}>Jump to the next bar</Button>
          <Button onClick={() => jump('previous')}>Jump to the previous bar</Button>
        </div>
      )}
      <TimelineGraph
        entries={entries}
        edges={edges}
        tray={t.cache.trayItems}
        trayTotal={t.cache.trayCount}
        today={p.today}
        orientation={p.orientation}
        lanes={lanes}
        edgeScope={flowOf === null ? 'none' : { flowId: flowOf }}
        lit={lit}
        dimKind={dimKind}
        selectedId={selected}
        onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
        onOpenField={(id, field) => open(id, field)}
        glideTo={glide}
        onVisibleDays={(from, to) => setVisible({ from, to })}
        onNeedWindow={t.loadWindow}
        onMoreTray={t.loadMoreTray}
        storageKey="gn.timeline.plannedVsActual"
      />
    </div>
  );
}
