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
import { NoteInspector, noteFocusHolds, type NoteFocus } from './note-inspector.js';
import type { PanelDeps } from './panel-deps.js';
import { PublishFlowBanner } from './publish-banner.js';
import { useContainerOrientation } from './use-container-orientation.js';
import { useScene } from './use-scene.js';
import { useShowNotes } from './use-show-notes.js';

export type WorkflowViewProps = GraphSlotProps & {
  /** `null` while loading or after a failure. */
  read: FlowRead | null;
  error: string | null;
  onRetry: () => void;
  deps: PanelDeps;
  /** Every write the view can make. */
  actions: FlowActions;
  /** Leaves the sheet for a note's own page. "Open note" is always drawn; the host must pass `onOpenNote`; unset, it does nothing (planner ruling 2026-10-04: T10-Q2). */
  onOpenNote?: (noteId: string) => void;
  /** Names a person in the Decision's passes; unset, the passes leave the name out. */
  nameOf?: (userId: string) => string | null;
};

/** A second tap on the same note block within this many milliseconds opens it (the stage's own double tap is for tickets). */
const NOTE_DOUBLE_MS = 400;

/**
 * The Workflow view, as a function of its props (the panel feeds it a live read; a test feeds it a fixed one).
 * The shared selection is the SHEET's (`selected`); with nothing selected, or a selection that is not in this flow, the ticket
 * the sheet is open on is the selected one (SH-5), so it wears the ring.
 */
export function WorkflowView(props: WorkflowViewProps) {
  const { read, error, onRetry, deps, actions, selected, onSelect, onOpenTicket, onOpenNote, onShowLinks, nameOf } = props;
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<FlowCanvasHandle>(null);
  const orientation = useContainerOrientation(rootRef, deps.measureWidth);
  const phone = orientation === 'portrait';
  const [showNotes, setShowNotes] = useShowNotes();
  const options = useMemo(() => (orientation === null ? null : { phone, orientation, showNotes }), [orientation, phone, showNotes]);
  const scene = useScene(read, options, deps);

  const shown = read === null ? null : selected !== null && read.nodes.some((n) => n.id === selected) ? selected : read.rootId;
  const open = useCallback((id: string) => onOpenTicket?.(id), [onOpenTicket]);
  // WG-7: a note block is selected here, in the view; the sheet's shared selection stays a ticket (D-W3-16).
  const [noteFocus, setNoteFocus] = useState<NoteFocus | null>(null);
  const lastNoteTap = useRef<{ id: string; at: number } | null>(null);
  const pick = useCallback(
    (hit: StagePick | null) => {
      if (hit === null || hit.kind === 'node') {
        setNoteFocus(null);
        lastNoteTap.current = null;
        onSelect(hit === null ? null : hit.id);
        return;
      }
      if (hit.kind !== 'note') return;
      if (hit.more !== null) {
        // planner ruling 2026-10-04: T10-Q1 — "+N notes" opens the ticket's Notes (spec WG-7): Details, scrolled to that ticket's Notes section; another ticket is opened there.
        setNoteFocus(null);
        lastNoteTap.current = null;
        onShowLinks({ section: 'notes', ticketId: hit.ticketId });
        if (hit.ticketId !== props.ticketId) onOpenTicket?.(hit.ticketId);
        return;
      }
      const again = lastNoteTap.current?.id === hit.id && Date.now() - lastNoteTap.current.at < NOTE_DOUBLE_MS;
      lastNoteTap.current = again ? null : { id: hit.id, at: Date.now() };
      if (again) onOpenNote?.(hit.id);
      else setNoteFocus({ kind: 'note', id: hit.id });
    },
    [onSelect, onOpenNote, onShowLinks, onOpenTicket, props.ticketId],
  );
  const fromList = useCallback(
    (id: string) => {
      setNoteFocus(null);
      onSelect(id);
      canvasRef.current?.focusNode(id);
    },
    [onSelect],
  );
  const showingNote = read !== null && showNotes && noteFocus !== null && noteFocusHolds(read, noteFocus) ? noteFocus : null;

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
          <FlowHeader read={read} showNotes={showNotes} onShowNotes={setShowNotes} onShowNeighbours={onShowLinks} />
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
            {showingNote !== null ? (
              <NoteInspector
                read={read}
                focus={showingNote}
                placement={phone ? 'card' : 'side'}
                onSelectTicket={fromList}
                onOpenNote={(id) => onOpenNote?.(id)}
              />
            ) : shown === null ? null : (
              <FlowInspector
                read={read}
                selectedId={shown}
                actions={actions}
                placement={phone ? 'card' : 'side'}
                onSelect={fromList}
                onOpen={open}
                onAddStep={addStep}
                {...(nameOf === undefined ? {} : { nameOf })}
              />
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
