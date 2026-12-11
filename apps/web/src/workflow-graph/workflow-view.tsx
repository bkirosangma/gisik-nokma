'use client';

import { useCallback, useMemo, useRef } from 'react';
import type { GraphSlotProps } from '@gisik-nokma/app-core';
import { FLOW_EMPTY_COPY, flowSummary } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead } from '@gisik-nokma/domain';
import type { Pick as StagePick } from '@gisik-nokma/flow-graph';
import { Button } from '@gisik-nokma/ui';
import { FlowCanvas, type FlowCanvasHandle } from './flow-canvas.js';
import { FlowHeader } from './flow-header.js';
import { FlowInspector } from './flow-inspector.js';
import { FlowList } from './flow-list.js';
import type { InspectorActions } from './inspector-actions.js';
import type { PanelDeps } from './panel-deps.js';
import { useContainerOrientation } from './use-container-orientation.js';
import { useScene } from './use-scene.js';

export type WorkflowViewProps = GraphSlotProps & {
  /** `null` while loading or after a failure. */
  read: FlowRead | null;
  error: string | null;
  onRetry: () => void;
  deps: PanelDeps;
  /** The inspector's writes. */
  actions: InspectorActions;
};

/**
 * The Workflow view, as a function of its props (the panel feeds it a live read; a test feeds it a fixed one).
 * The shared selection is the SHEET's (`selected`); with nothing selected, or a selection that is not in this flow, the ticket
 * the sheet is open on is the selected one (SH-5), so it wears the ring.
 */
export function WorkflowView(props: WorkflowViewProps) {
  const { read, error, onRetry, deps, actions, selected, onSelect, onOpenTicket, onShowLinks } = props;
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<FlowCanvasHandle>(null);
  const orientation = useContainerOrientation(rootRef, deps.measureWidth);
  const phone = orientation === 'portrait';
  const options = useMemo(() => (orientation === null ? null : { phone, orientation, showNotes: false }), [orientation, phone]);
  const scene = useScene(read, options, deps);

  const shown = read === null ? null : selected !== null && read.nodes.some((n) => n.id === selected) ? selected : read.rootId;
  const open = useCallback((id: string) => onOpenTicket?.(id), [onOpenTicket]);
  const pick = useCallback(
    (hit: StagePick | null) => {
      if (hit === null) onSelect(null);
      else if (hit.kind === 'node') onSelect(hit.id);
    },
    [onSelect],
  );
  const fromList = useCallback(
    (id: string) => {
      onSelect(id);
      canvasRef.current?.focusNode(id);
    },
    [onSelect],
  );

  const summary = read === null ? null : flowSummary(read);
  const label = summary === null ? 'Workflow graph' : `Flow of ${summary.tickets} ${summary.tickets === 1 ? 'ticket' : 'tickets'} with ${summary.leadsTo} ${summary.leadsTo === 1 ? 'link' : 'links'}. The list below gives the same flow in order.`;

  return (
    <section ref={rootRef} className="gn-wf" aria-label="Workflow" data-orientation={orientation ?? undefined}>
      {read === null && error === null ? (
        <div className="gn-skeleton gn-wf__loading" role="group" aria-label="Loading the flow" aria-busy="true" />
      ) : null}
      {error !== null || scene.error !== null ? (
        <div className="gn-wf__error" role="alert">
          <p>The flow could not be loaded. {error ?? scene.error}</p>
          <Button onClick={onRetry}>Try again</Button>
        </div>
      ) : null}
      {read !== null ? (
        <>
          <FlowHeader read={read} showNotes={false} onShowNeighbours={onShowLinks} />
          {summary !== null && summary.tickets === 1 && read.edges.length === 0 ? <p className="gn-wf__empty">{FLOW_EMPTY_COPY}</p> : null}
          <div className="gn-wf__body">
            <div className="gn-wf__stage">
              <FlowCanvas
                ref={canvasRef}
                frame={scene.frame !== null && scene.frame.flowId === read.flowId ? scene.frame : null}
                label={label}
                selectedId={shown}
                deps={deps}
                onPick={pick}
                onOpen={open}
              />
            </div>
            {shown === null ? null : (
              <FlowInspector read={read} selectedId={shown} actions={actions} placement={phone ? 'card' : 'side'} onSelect={fromList} onOpen={open} />
            )}
          </div>
          <FlowList read={read} selectedId={shown} onSelect={fromList} onOpen={open} />
        </>
      ) : null}
    </section>
  );
}
