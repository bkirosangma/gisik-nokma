'use client';

import { useEffect, useRef, useState } from 'react';
import { decisionExtrasOf, inspectorOf, labelProblem, LABEL_PROBLEM_COPY, parseEstimate, PASSES_HEADING, type InspectorModel, type LinkRow } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead } from '@gisik-nokma/domain';
import { Button, Switch, Toast } from '@gisik-nokma/ui';
import { DecideControl } from './decide-control.js';
import type { DecideActions } from './decide-actions.js';
import type { ActionResult, InspectorActions } from './inspector-actions.js';

export const WAIT_FOR_ALL_HELPER = 'Off: it moves as soon as any ticket that leads here is done. On: it waits for all of them.';

export type FlowInspectorProps = {
  read: FlowRead;
  selectedId: string;
  actions: InspectorActions & DecideActions;
  /** Names a person for the passes list (`null` leaves the name out). Unset: no names. */
  nameOf?: (userId: string) => string | null;
  /** `side` on a wide sheet (the right-hand column), `card` below 40rem (under the canvas). */
  placement: 'side' | 'card';
  onSelect: (id: string) => void;
  onOpen: (id: string) => void;
  /** Where a step is added without hovering: the phone has no hover, so the inspector offers it too (WG-4). */
  onAddStep?: (id: string) => void;
};

/**
 * The selected ticket's panel (WG-3). It shows what the read says and writes through `actions`; a refusal is a sentence under the
 * thing the person did, and the control stays as the read has it. Sections that do not apply are not drawn.
 */
export function FlowInspector({ read, selectedId, actions, placement, onSelect, onOpen, onAddStep, nameOf }: FlowInspectorProps) {
  const model = inspectorOf(read, selectedId);
  const extras = decisionExtrasOf(read, selectedId, nameOf ?? (() => null));
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ message: string; run: () => Promise<ActionResult> } | null>(null);
  useEffect(() => setError(null), [selectedId]);
  if (model === null || extras === null) return null;

  const run = async (act: () => Promise<ActionResult>, afterRemoved?: string): Promise<boolean> => {
    setError(null);
    const result = await act();
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    if (afterRemoved !== undefined && result.undo !== undefined) setUndo({ message: afterRemoved, run: result.undo });
    return true;
  };

  return (
    <aside className="gn-wf-inspector" data-placement={placement} aria-label="Selected ticket">
      <header className="gn-wf-inspector__head">
        <p className="gn-wf-inspector__key">
          <span>{model.ref}</span>
          {model.typeLabel === null ? null : <span className="gn-wf-inspector__type">{model.typeLabel}</span>}
        </p>
        <h3 className="gn-wf-inspector__title">{model.title}</h3>
        <ul className="gn-wf-inspector__facts" aria-label="Facts">
          <li className="gn-wf-inspector__fact">
            <span className="gn-wf-legend__dot" data-category={model.state.category} aria-hidden="true" />
            {model.state.name}
          </li>
          {model.assignee === null ? null : <li className="gn-wf-inspector__fact">{model.assignee}</li>}
          {model.due === null ? null : <li className="gn-wf-inspector__fact">{`Due ${model.due}`}</li>}
        </ul>
      </header>
      <p className="gn-wf-inspector__sentence">{model.sentence}</p>
      {extras.resolution === null ? null : <p className="gn-wf-inspector__resolution">{extras.resolution}</p>}
      {error === null ? null : (
        <p className="gn-wf-inspector__error" role="alert">
          {error}
        </p>
      )}
      <WaitForAll model={model} onChange={(on) => run(() => actions.setWaitForAll(model.id, on))} />
      <LinkSection
        title="Comes after"
        rows={model.comesAfter}
        onSelect={onSelect}
      />
      <LeadsTo
        model={model}
        onSelect={onSelect}
        onRename={(row, next) => run(() => actions.relabel(row.edgeId, next))}
        onRemove={(row) => run(() => actions.removeLink(row.edgeId), `Removed the link to ${row.other.label}.`)}
      />
      {extras.decide === null ? null : <DecideControl key={model.id} read={read} model={extras.decide} actions={actions} />}
      {extras.passes.length === 0 ? null : (
        <section className="gn-wf-inspector__section" aria-label={PASSES_HEADING}>
          <h4 className="gn-wf-inspector__heading">{PASSES_HEADING}</h4>
          <ul className="gn-wf-inspector__moves">
            {extras.passes.map((row) => (
              <li key={row.pass} className="gn-wf-inspector__move">
                {row.text}
              </li>
            ))}
          </ul>
        </section>
      )}
      {model.reworkEstimate.shown ? <ReworkEstimate key={`${model.id}:${model.reworkEstimate.value ?? ''}`} value={model.reworkEstimate.value} onSave={(days) => run(() => actions.setReworkEstimate(model.id, days))} /> : null}
      {extras.alternates.map((row) => (
        <p key={row.ticketId} className="gn-wf-inspector__alternate">
          <button type="button" className="gn-wf-link" onClick={() => onSelect(row.ticketId)}>
            {row.text}
          </button>
        </p>
      ))}
      {model.autoMoves.length === 0 ? null : (
        <section className="gn-wf-inspector__section" aria-label="Automatic moves in this flow">
          <h4 className="gn-wf-inspector__heading">Automatic moves in this flow</h4>
          <ul className="gn-wf-inspector__moves">
            {model.autoMoves.map((move) => (
              <li key={`${move.ticketId}:${move.at}`} className="gn-wf-inspector__move">
                {move.text}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="gn-wf-inspector__buttons">
        <Button className="gn-wf-inspector__open" onClick={() => onOpen(model.id)}>
          Open ticket
        </Button>
        {onAddStep === undefined ? null : <Button onClick={() => onAddStep(model.id)}>Add next step</Button>}
      </div>
      <Toast
        open={undo !== null}
        message={undo?.message ?? ''}
        undo={undo === null ? null : { onUndo: () => void run(undo.run).then(() => setUndo(null)) }}
        onDismiss={() => setUndo(null)}
      />
    </aside>
  );
}

function WaitForAll({ model, onChange }: { model: InspectorModel; onChange: (on: boolean) => Promise<boolean> }) {
  // Shown NOW, taken back if the write is refused: the read catches up when the stream says so.
  const [shown, setShown] = useState<boolean | null>(null);
  useEffect(() => setShown(null), [model.id, model.waitForAll.on]);
  if (!model.waitForAll.shown) return null;
  return (
    <section className="gn-wf-inspector__section" aria-label="Wait for all incoming">
      <Switch
        checked={shown ?? model.waitForAll.on}
        onChange={(next) => {
          setShown(next);
          void onChange(next).then((ok) => {
            if (!ok) setShown(null);
          });
        }}
      >
        Wait for all incoming
      </Switch>
      <p className="gn-wf-inspector__helper">{WAIT_FOR_ALL_HELPER}</p>
    </section>
  );
}

function LinkSection({ title, rows, onSelect }: { title: string; rows: LinkRow[]; onSelect: (id: string) => void }) {
  if (rows.length === 0) return null;
  return (
    <section className="gn-wf-inspector__section" aria-label={title}>
      <h4 className="gn-wf-inspector__heading">{title}</h4>
      <ul className="gn-wf-inspector__links">
        {rows.map((row) => (
          <li key={row.edgeId} className="gn-wf-inspector__link">
            <button type="button" className="gn-wf-link" onClick={() => onSelect(row.other.id)}>
              <strong>{row.other.label}</strong> {row.other.title}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LeadsTo({
  model,
  onSelect,
  onRename,
  onRemove,
}: {
  model: InspectorModel;
  onSelect: (id: string) => void;
  onRename: (row: LinkRow, next: string | null) => Promise<boolean>;
  onRemove: (row: LinkRow) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  if (model.leadsTo.length === 0) return null;
  return (
    <section className="gn-wf-inspector__section" aria-label="Leads to">
      <h4 className="gn-wf-inspector__heading">Leads to</h4>
      <ul className="gn-wf-inspector__links">
        {model.leadsTo.map((row) => (
          <li key={row.edgeId} className="gn-wf-inspector__link">
            {editing === row.edgeId ? (
              <RenameRow
                row={row}
                others={model.leadsTo.filter((r) => r.edgeId !== row.edgeId).map((r) => r.label)}
                decision={model.isDecision}
                onCancel={() => setEditing(null)}
                onSave={async (next) => {
                  if (await onRename(row, next)) setEditing(null);
                }}
              />
            ) : (
              <>
                {row.label === null ? null : <span className="gn-wf-pill">{row.loop ? `${row.label} (loop)` : row.label}</span>}
                <button type="button" className="gn-wf-link" onClick={() => onSelect(row.other.id)}>
                  <strong>{row.other.label}</strong> {row.other.title}
                </button>
                <span className="gn-wf-inspector__row-actions">
                  <button type="button" className="gn-wf-link" aria-label={`Rename the link to ${row.other.label}`} onClick={() => setEditing(row.edgeId)}>
                    Rename
                  </button>
                  <button type="button" className="gn-wf-link" aria-label={`Remove the link to ${row.other.label}`} onClick={() => void onRemove(row)}>
                    Remove
                  </button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function RenameRow({ row, others, decision, onCancel, onSave }: { row: LinkRow; others: Array<string | null>; decision: boolean; onCancel: () => void; onSave: (next: string | null) => Promise<void> }) {
  const [text, setText] = useState(row.label ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (): Promise<void> => {
    const found = labelProblem(text, others, decision);
    if (found !== null) {
      setProblem(LABEL_PROBLEM_COPY[found]);
      return;
    }
    setProblem(null);
    const next = text.trim() === '' ? null : text.trim();
    // An unchanged name writes nothing (a relabel is a remove and an add, two History entries for no change).
    if (next === row.label) onCancel();
    else await onSave(next);
  };
  return (
    <form
      className="gn-wf-inspector__rename"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <input className="gn-wf-input" aria-label="Branch name" value={text} onChange={(event) => setText(event.target.value)} />
      <Button type="submit">Save</Button>
      <Button onClick={onCancel}>Cancel</Button>
      {problem === null ? null : (
        <p className="gn-wf-inspector__error" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}

function ReworkEstimate({ value, onSave }: { value: number | null; onSave: (days: number | null) => Promise<boolean> }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const [problem, setProblem] = useState<string | null>(null);
  // The last value sent: `value` lags the debounced read, so Enter then blur would otherwise file the same claim twice.
  const sent = useRef(value);
  const commit = (): void => {
    const parsed = parseEstimate(text);
    if (!parsed.ok) {
      setProblem(parsed.message);
      return;
    }
    setProblem(null);
    if (parsed.value === sent.current) return;
    const before = sent.current;
    sent.current = parsed.value;
    void onSave(parsed.value).then((ok) => {
      if (ok) return;
      // Refused: the field goes back to what the read has, as the switch does.
      sent.current = before;
      setText(before === null ? '' : String(before));
    });
  };
  return (
    <section className="gn-wf-inspector__section" aria-label="Rework estimate">
      <label className="gn-wf-inspector__heading" htmlFor="gn-wf-rework">
        Rework estimate (days)
      </label>
      <input
        id="gn-wf-rework"
        className="gn-wf-input"
        inputMode="numeric"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
      <p className="gn-wf-inspector__helper">How long the second and later passes take. Blank uses the estimate.</p>
      {problem === null ? null : (
        <p className="gn-wf-inspector__error" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}
