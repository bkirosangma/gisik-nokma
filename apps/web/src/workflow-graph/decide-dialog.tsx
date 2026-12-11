'use client';

import { useMemo, useRef, useState } from 'react';
import {
  canConfirm,
  CLOSE_NOT_TAKEN,
  closeStartedOf,
  confirmationOf,
  finishStateOf,
  KEEP_GOING,
  RECORD_ONLY_NOTE,
  type StartedChoice,
} from '@gisik-nokma/app-core/workflow-graph';
import type { DecidePlanRead, FlowRead } from '@gisik-nokma/domain';
import { Button, Dialog } from '@gisik-nokma/ui';
import type { DecideActions } from './decide-actions.js';

export type DecideDialogProps = {
  read: FlowRead;
  decisionId: string;
  /** The outcome being chosen; `null` clears. */
  outcome: string | null;
  plan: DecidePlanRead;
  actions: DecideActions;
  onClose: () => void;
};

const OPTIONS: ReadonlyArray<{ value: StartedChoice; label: string }> = [
  { value: 'keep', label: KEEP_GOING },
  { value: 'close', label: CLOSE_NOT_TAKEN },
];

/**
 * PS-6: the confirmation at the moment of choosing. It says what else will move, asks about each started ticket on the branch being
 * left (two options of EQUAL weight, neither chosen for the person, Confirm waits for every answer) and, for a plan the engine would
 * refuse, says so and offers only Close. A refusal of the write stays here with its reason; nothing was changed.
 */
export function DecideDialog({ read, decisionId, outcome, plan, actions, onClose }: DecideDialogProps) {
  const confirmation = useMemo(() => confirmationOf(read, plan), [read, plan]);
  const [choices, setChoices] = useState<Record<string, StartedChoice | undefined>>({});
  const [finishId, setFinishId] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const firstOption = useRef<HTMLInputElement>(null);
  const current = read.nodes.find((n) => n.id === decisionId)?.outcome ?? null;
  const title = outcome === null ? 'Clear this decision' : current === null ? `Choose ${outcome}` : `Change the decision to ${outcome}`;
  const finish = finishStateOf(finishId);
  const ready = canConfirm(confirmation, choices, finish);
  const recordOnly = finish === null;

  const confirm = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    const closes = closeStartedOf(confirmation, choices, finish);
    const result = finish === undefined ? await actions.decide(decisionId, outcome, closes) : await actions.decide(decisionId, outcome, closes, finish);
    setBusy(false);
    if (result.ok) onClose();
    else setProblem(result.message);
  };

  return (
    <Dialog
      open
      title={title}
      onClose={onClose}
      initialFocusRef={confirmation.finish !== undefined || confirmation.started.length > 0 ? firstOption : undefined}
      footer={
        confirmation.blocked !== null ? (
          <Button onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" busy={busy} disabled={!ready} onClick={() => void confirm()}>
              Confirm
            </Button>
          </>
        )
      }
    >
      <div className="gn-wf-decide-dialog">
        {recordOnly ? <p>{RECORD_ONLY_NOTE}</p> : null}
        {recordOnly || confirmation.summary === null ? null : <p>{confirmation.summary}</p>}
        {recordOnly || confirmation.hidden === null ? null : <p>{confirmation.hidden}</p>}
        {confirmation.blocked === null ? null : (
          <p className="gn-wf-inspector__error" role="alert">
            {confirmation.blocked}
          </p>
        )}
        {confirmation.blocked !== null || confirmation.finish === undefined ? null : (
          <fieldset className="gn-wf-choice">
            <legend className="gn-wf-choice__question">{confirmation.finish.text}</legend>
            <div className="gn-wf-choice__options">
              {confirmation.finish.options.map((option, column) => (
                <label key={option.id} className="gn-wf-choice__option">
                  <input
                    ref={column === 0 ? firstOption : undefined}
                    type="radio"
                    name="finish-state"
                    value={option.id}
                    checked={finishId === option.id}
                    onChange={() => setFinishId(option.id)}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {confirmation.blocked !== null || recordOnly
          ? null
          : confirmation.started.map((question, row) => (
              <fieldset key={question.ticketId} className="gn-wf-choice">
                <legend className="gn-wf-choice__question">{question.text}</legend>
                <div className="gn-wf-choice__options">
                  {OPTIONS.map((option, column) => (
                    <label key={option.value} className="gn-wf-choice__option">
                      <input
                        ref={confirmation.finish === undefined && row === 0 && column === 0 ? firstOption : undefined}
                        type="radio"
                        name={`started-${question.ticketId}`}
                        value={option.value}
                        checked={choices[question.ticketId] === option.value}
                        onChange={() => setChoices((prior) => ({ ...prior, [question.ticketId]: option.value }))}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
        {problem === null ? null : (
          <p className="gn-wf-inspector__error" role="alert">
            {problem}
          </p>
        )}
      </div>
    </Dialog>
  );
}
