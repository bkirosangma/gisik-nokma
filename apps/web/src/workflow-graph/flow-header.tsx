'use client';

import { flowSummary, legendOf, SHOW_NOTES_LABEL, ticketsInFlowLabel, type LegendItem } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead } from '@gisik-nokma/domain';
import { Switch } from '@gisik-nokma/ui';

const GLYPH: Record<Exclude<LegendItem['kind'], 'status'>, string> = { waits: '⋂', draft: '', note: '', 'not-taken': '', loop: '↺' };

/**
 * The strip above the canvas (FL-4, WG-6): the two link counts, the legend of THIS flow, and the ticket count. A status in the
 * legend carries its NAME next to its dot, as on the cards, so a colour is never the only way to read it (WG-10).
 */
export function FlowHeader({ read, showNotes, onShowNotes, onShowNeighbours }: { read: FlowRead; showNotes: boolean; onShowNotes: (on: boolean) => void; onShowNeighbours: () => void }) {
  const summary = flowSummary(read);
  const legend = legendOf(read, showNotes);
  return (
    <>
      <div className="gn-wf-bar">
        <ul className="gn-wf-chips" aria-label="Flow summary">
          <li className="gn-wf-chip">
            Leads to <strong>{summary.leadsTo}</strong>
          </li>
          {summary.blocks > 0 ? (
            <li className="gn-wf-chip gn-wf-chip--blocks">
              Blocks <strong>{summary.blocks}</strong>
            </li>
          ) : null}
          {summary.notes > 0 ? (
            <li className="gn-wf-chip gn-wf-chip--notes">
              Notes <strong>{summary.notes}</strong>
            </li>
          ) : null}
        </ul>
        <ul className="gn-wf-legend" aria-label="Legend">
          {legend.map((item) => (
            <li key={`${item.kind}:${item.label}`} className="gn-wf-legend__item" data-kind={item.kind}>
              {item.kind === 'status' ? (
                <span className="gn-wf-legend__dot" data-category={item.category} aria-hidden="true" />
              ) : (
                <span className={`gn-wf-legend__mark gn-wf-legend__mark--${item.kind}`} aria-hidden="true">
                  {GLYPH[item.kind]}
                </span>
              )}
              {item.label}
            </li>
          ))}
        </ul>
        {summary.notes > 0 ? (
          <Switch checked={showNotes} onChange={onShowNotes}>
            {SHOW_NOTES_LABEL}
          </Switch>
        ) : null}
        <p className="gn-wf-count">{ticketsInFlowLabel(summary.tickets)}</p>
      </div>
      {read.truncated ? (
        <p className="gn-wf-truncated" role="status">
          Showing {read.nodes.length} of the first {read.reached} reached.{' '}
          <button type="button" className="gn-wf-link" onClick={onShowNeighbours}>
            Open this ticket&apos;s neighbours only
          </button>
        </p>
      ) : null}
    </>
  );
}
