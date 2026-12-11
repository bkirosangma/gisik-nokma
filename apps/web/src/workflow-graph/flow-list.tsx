'use client';

import { useId } from 'react';
import { FLOW_LIST_HEADING, listRows } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead } from '@gisik-nokma/domain';

/**
 * The keyboard and screen-reader path (WG-4): the flow in order, one row per ticket. The first press on a row selects it (and
 * the canvas centres it); a press on the row that is already selected, or a double click, opens the ticket.
 */
export function FlowList({ read, selectedId, onSelect, onOpen }: { read: FlowRead; selectedId: string | null; onSelect: (id: string) => void; onOpen: (id: string) => void }) {
  const headingId = useId();
  return (
    <section className="gn-wf-list" aria-labelledby={headingId}>
      <h3 id={headingId} className="gn-wf-list__heading">
        {FLOW_LIST_HEADING}
      </h3>
      <ol className="gn-wf-list__rows">
        {listRows(read).map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="gn-wf-list__row"
              aria-current={row.id === selectedId ? 'true' : undefined}
              onClick={() => (row.id === selectedId ? onOpen(row.id) : onSelect(row.id))}
              onDoubleClick={() => onOpen(row.id)}
            >
              {row.text}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
