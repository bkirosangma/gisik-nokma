'use client';
import dynamic from 'next/dynamic';
import type { GraphSlotComponent, GraphSlotProps } from '@gisik-nokma/app-core';
import { useAppServices } from '../providers.js';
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
export function TicketTimelinePanel({ workspaceId, ticketId, selected, onSelect, onOpenField }: GraphSlotProps) {
  const { dataSource } = useAppServices();
  const today = useIstToday();
  const phone = useIsPhone();
  return (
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
  );
}

export const TicketTimelineTab: GraphSlotComponent = (props) => <TicketTimelinePanel {...props} />;
