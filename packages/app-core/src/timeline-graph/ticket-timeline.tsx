import { useMemo, type ReactElement } from 'react';
import { Skeleton, SkeletonRegion } from '@gisik-nokma/ui';
import type { DataSource } from '../data-source.js';
import { useLiveQuery } from '../views/use-live-query.js';
import { memberLabel } from '../member-label.js';
import { COPY } from './labels.js';
import { fromFlowRead } from './model.js';
import { TimelineGraph } from './timeline-graph.js';

export type TicketTimelineProps = {
  source: DataSource;
  workspaceId: string;
  ticketId: string;
  today: string;
  orientation: 'landscape' | 'portrait';
  selected: string | null;
  onSelect: (ticketId: string) => void;
  onOpenField: (ticketId: string, field: 'dates' | 'estimate') => void;
};

/** The localStorage key of the Planned vs actual switch: one per browser, shared by every Timeline view (TG-3). */
export const PLANNED_VS_ACTUAL_KEY = 'gn.timeline.plannedVsActual';

/**
 * The sheet's Timeline view (TG-1, TG-8): the flow whole, ONE `getFlow`, live through the workspace stream. It never asks `/v1/timeline/*`: that is Home's and the project's read.
 */
export function TicketTimeline(p: TicketTimelineProps): ReactElement {
  const flow = useLiveQuery(p.source, p.workspaceId, `flow:${p.ticketId}`, () => p.source.query.getFlow(p.workspaceId, p.ticketId), { cacheKey: `flow:${p.ticketId}` });
  // The revised mark names who revised (PS-6); a reviser outside the roster leaves "by ..." out rather than printing an id.
  const members = useLiveQuery(p.source, p.workspaceId, p.workspaceId, () => p.source.query.getMembers(p.workspaceId));
  const model = useMemo(() => {
    if (flow.data === null) return null;
    const nameOf = (id: string): string | null => {
      const m = members.data?.find((x) => x.id === id);
      return m === undefined ? null : memberLabel(m);
    };
    return fromFlowRead(flow.data, p.today, nameOf);
  }, [flow.data, p.today, members.data]);
  if (model === null) {
    if (flow.error !== null && flow.settled) {
      return (
        <div className="gn-tlg-state" role="alert">
          <p>{COPY.error}</p>
          <button type="button" className="gn-button" onClick={flow.reload}>{COPY.retry}</button>
        </div>
      );
    }
    return (
      <SkeletonRegion label="Timeline" className="gn-tlg gn-tlg--loading">
        <Skeleton shape="block" height="100%" />
      </SkeletonRegion>
    );
  }
  return (
    <TimelineGraph
      entries={model.entries} edges={model.edges} tray={model.tray} today={p.today} orientation={p.orientation}
      selectedId={p.selected} onSelect={p.onSelect} onOpenField={p.onOpenField} storageKey={PLANNED_VS_ACTUAL_KEY}
    />
  );
}
