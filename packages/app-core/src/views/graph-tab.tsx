import { createElement, useState, type ReactElement } from 'react';
import { SegmentedControl } from '@gisik-nokma/ui';
import { availableGraphViews, chooseGraphView, GRAPH_VIEW_LABEL, readGraphView, writeGraphView, type GraphSlotProps, type GraphSlots, type GraphViewId } from './graph-slots.js';

export type GraphTabProps = GraphSlotProps & { slots: GraphSlots };

/** The Graph tab's body: the inner switch (two or more views) and the chosen view. */
export function GraphTab({ slots, ...slotProps }: GraphTabProps): ReactElement | null {
  const available = availableGraphViews(slots);
  const [chosen, setChosen] = useState<string | null>(() => readGraphView());
  const view = chooseGraphView(available, chosen);
  if (view === null) return null;
  const slot = slots[view];
  if (slot === undefined) return null;
  return (
    <div className="gn-ticket-sheet__graph">
      {available.length >= 2 ? (
        <SegmentedControl
          options={available.map((id) => ({ value: id, label: GRAPH_VIEW_LABEL[id] }))}
          value={view}
          onChange={(next: GraphViewId) => {
            setChosen(next);
            writeGraphView(next);
          }}
          aria-label="Graph views"
        />
      ) : null}
      {createElement(slot, { key: view, ...slotProps })}
    </div>
  );
}
