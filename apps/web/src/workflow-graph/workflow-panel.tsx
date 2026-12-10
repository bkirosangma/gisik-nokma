'use client';
import type { GraphSlotProps } from '@gisik-nokma/app-core';

/** The Workflow view's panel. T7 fills it; until then it only holds the place and the accessible name. */
export function WorkflowPanel(_props: GraphSlotProps) {
  return (
    <section className="gn-wf" aria-label="Workflow" aria-busy="true">
      <p className="gn-wf__note">Loading the flow…</p>
    </section>
  );
}
