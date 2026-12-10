'use client';
import type { GraphSlotProps } from '@gisik-nokma/app-core';

/**
 * The Workflow view's panel. T7 fills it; until then it only holds the place and the accessible name. No "Loading …" sentence:
 * the loading line is retired (25.121), a placeholder is a skeleton block.
 */
export function WorkflowPanel(_props: GraphSlotProps) {
  return (
    <section className="gn-wf" aria-label="Workflow" aria-busy="true">
      <div className="gn-skeleton" aria-hidden="true" />
    </section>
  );
}
