'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import type { GraphSlotProps } from '@gisik-nokma/app-core';
import { FLOW_EMPTY_COPY, flowSummary } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead } from '@gisik-nokma/domain';
import type { Pick as StagePick } from '@gisik-nokma/flow-graph';
import { Button, Toast } from '@gisik-nokma/ui';
import { FlowCanvas, type FlowCanvasHandle } from './flow-canvas.js';
import { FlowHeader } from './flow-header.js';
import type { FlowActions } from './flow-actions.js';
import { FlowInspector } from './flow-inspector.js';
import { FlowList } from './flow-list.js';
import { LinkLabelDialog } from './link-label-dialog.js';
import { NewStepForm } from './new-step-form.js';
import type { PanelDeps } from './panel-deps.js';
import { PublishFlowBanner } from './publish-banner.js';
import { useContainerOrientation } from './use-container-orientation.js';
import { useScene } from './use-scene.js';

export type WorkflowViewProps = GraphSlotProps & {
  /** `null` while loading or after a failure. */
  read: FlowRead | null;
  error: string | null;
  onRetry: () => void;
  deps: PanelDeps;
  /** Every write the view can make. */
  actions: FlowActions;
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

  // Creating steps and links (CR-1, WG-4). `adding` is the source of the open form; `linking` is a drag out of a Decision awaiting its name.
  const [adding, setAdding] = useState<string | null>(null);
  const [linking, setLinking] = useState<{ fromId: string; toId: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const addStep = useCallback((id: string) => setAdding(id), []);
  const link = useCallback(
    (fromId: string, toId: string) => {
      if (read?.nodes.find((n) => n.id === fromId)?.kind === 'decision') {
        setLinking({ fromId, toId });
        return;
      }
      void actions.addLink(fromId, toId, null).then((result) => setNotice(result.ok ? 'Link added.' : result.message));
    },
    [actions, read],
  );
  const publish = useCallback(async () => {
    const outcome = await actions.publishFlow();
    if (outcome.ok) setNotice(`Published ${outcome.published} ${outcome.published === 1 ? 'ticket' : 'tickets'}.`);
    return outcome;
  }, [actions]);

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
          <PublishFlowBanner read={read} onPublish={publish} />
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
                onAdd={addStep}
                {...(phone ? {} : { onLink: link })}
              />
            </div>
            {shown === null ? null : (
              <FlowInspector read={read} selectedId={shown} actions={actions} placement={phone ? 'card' : 'side'} onSelect={fromList} onOpen={open} onAddStep={addStep} />
            )}
          </div>
          <FlowList read={read} selectedId={shown} onSelect={fromList} onOpen={open} />
          {adding !== null && read.nodes.some((n) => n.id === adding) ? (
            <NewStepForm
              read={read}
              source={read.nodes.find((n) => n.id === adding)!}
              onSubmit={(value) => actions.createStep(adding, value)}
              onCancel={() => setAdding(null)}
            />
          ) : null}
          {linking !== null ? (
            <LinkLabelDialog
              read={read}
              fromId={linking.fromId}
              toId={linking.toId}
              onCancel={() => setLinking(null)}
              onSubmit={(label) => {
                void actions.addLink(linking.fromId, linking.toId, label).then((result) => setNotice(result.ok ? 'Link added.' : result.message));
                setLinking(null);
              }}
            />
          ) : null}
        </>
      ) : null}
      <Toast open={notice !== null} message={notice ?? ''} onDismiss={() => setNotice(null)} />
    </section>
  );
}
