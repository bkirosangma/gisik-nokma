'use client';
import dynamic from 'next/dynamic';
import type { GraphSlotComponent, GraphSlotProps } from '@gisik-nokma/app-core';
import type { FlowRead } from '@gisik-nokma/domain';
import { useAppServices } from '../providers.js';
import { FlowInspector } from '../workflow-graph/flow-inspector.js';
import type { DecideActions } from '../workflow-graph/decide-actions.js';
import type { InspectorActions } from '../workflow-graph/inspector-actions.js';
import { useFlow } from '../workflow-graph/use-flow.js';
import { useFlowActions } from '../workflow-graph/use-flow-actions.js';
import { useIsPhone } from '../use-is-phone.js';
import { useIstToday } from '../use-ist-today.js';

/** Client-only: the scroller measures the DOM and the adapter reads the clock and matchMedia. A route that opens no graph pays nothing. */
const TicketTimeline = dynamic(() => import('@gisik-nokma/app-core/timeline-graph').then((m) => m.TicketTimeline), {
  ssr: false,
  loading: () => <div className="gn-tlg gn-tlg--loading" aria-busy="true" />,
});

/**
 * The ticket sheet's `timelineGraphSlot` (WTG Part 4 T5): the clock (`useIstToday`), the breakpoint (`useIsPhone`) and the data source are
 * read HERE, so the timeline code itself reads none of them. The sheet's selection and its field door arrive as props (D-W3-16).
 */
export function TimelineBottomCard(p: { read: FlowRead | null; selected: string | null; actions: InspectorActions & DecideActions; onSelect: (id: string) => void; onOpen: (id: string) => void }) {
  // Only a bar the person picked, a bar outside this flow draws nothing (the inspector returns null); unlike the Workflow view there is no fallback to the sheet's ticket.
  if (p.read === null || p.selected === null) return null;
  return <FlowInspector read={p.read} selectedId={p.selected} actions={p.actions} placement="card" onSelect={p.onSelect} onOpen={p.onOpen} />;
}

export function TicketTimelinePanel({ workspaceId, ticketId, selected, onSelect, onOpenField, onOpenTicket }: GraphSlotProps) {
  const { dataSource } = useAppServices();
  const today = useIstToday();
  const phone = useIsPhone();
  const { read } = useFlow(dataSource, workspaceId, ticketId);
  const actions = useFlowActions(read, workspaceId);
  return (
    <>
    <TicketTimeline
      source={dataSource}
      workspaceId={workspaceId}
      ticketId={ticketId}
      today={today}
      orientation={phone ? 'portrait' : 'landscape'}
      selected={selected}
      onSelect={onSelect}
      onOpenField={onOpenField ?? (() => undefined)}
    />
    <TimelineBottomCard read={read} selected={selected} actions={actions} onSelect={onSelect} onOpen={(id) => onOpenTicket?.(id)} />
    </>
  );
}

export const TicketTimelineTab: GraphSlotComponent = (props) => <TicketTimelinePanel {...props} />;
