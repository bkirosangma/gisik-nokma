'use client';

import { useRef, useState } from 'react';
import { CLEAR_LABEL, confirmationOf, DECIDE_HEADING, type DecideModel } from '@gisik-nokma/app-core/workflow-graph';
import type { DecidePlanRead, FlowRead } from '@gisik-nokma/domain';
import { Button } from '@gisik-nokma/ui';
import type { DecideActions } from './decide-actions.js';
import { DecideDialog } from './decide-dialog.js';

type Phase = { kind: 'idle' } | { kind: 'working' } | { kind: 'confirming'; outcome: string | null; plan: DecidePlanRead };

export type DecideControlProps = { read: FlowRead; model: DecideModel; actions: DecideActions };

/**
 * DC-6: one button per outgoing label with the chosen one marked (by a check and `aria-pressed`, never by colour alone), and Clear.
 * A choice first asks the server what it would move (PS-6). When it moves nothing but the Decision it is written at once; otherwise
 * the confirmation opens first. A refusal is a sentence under the buttons, and the buttons stay as the read has them.
 */
export function DecideControl({ read, model, actions }: DecideControlProps) {
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(read);
  latest.current = read;

  const choose = async (outcome: string | null): Promise<void> => {
    setProblem(null);
    setPhase({ kind: 'working' });
    const preview = await actions.previewDecide(model.decisionId, outcome);
    if (!preview.ok) {
      setProblem(preview.message);
      setPhase({ kind: 'idle' });
      return;
    }
    if (confirmationOf(latest.current, preview.plan).needed) {
      setPhase({ kind: 'confirming', outcome, plan: preview.plan });
      return;
    }
    const written = await actions.decide(model.decisionId, outcome, []);
    if (!written.ok) setProblem(written.message);
    setPhase({ kind: 'idle' });
  };

  const locked = model.disabled !== null || phase.kind !== 'idle';
  return (
    <section className="gn-wf-inspector__section" aria-label={DECIDE_HEADING}>
      <h4 className="gn-wf-inspector__heading">{DECIDE_HEADING}</h4>
      {model.disabled === null ? null : <p className="gn-wf-inspector__helper">{model.disabled}</p>}
      <div className="gn-wf-decide" role="group" aria-label="Outcome">
        {model.choices.map((choice) => (
          <Button
            key={choice.label}
            className="gn-wf-decide__choice"
            aria-pressed={choice.chosen}
            disabled={locked}
            onClick={() => {
              if (!choice.chosen) void choose(choice.label);
            }}
          >
            {choice.chosen ? <span aria-hidden="true">{'✓ '}</span> : null}
            {choice.label}
          </Button>
        ))}
        {model.canClear ? (
          <Button className="gn-wf-decide__choice" disabled={locked} onClick={() => void choose(null)}>
            {CLEAR_LABEL}
          </Button>
        ) : null}
      </div>
      {problem === null ? null : (
        <p className="gn-wf-inspector__error" role="alert">
          {problem}
        </p>
      )}
      {phase.kind === 'confirming' ? (
        <DecideDialog
          read={read}
          decisionId={model.decisionId}
          outcome={phase.outcome}
          plan={phase.plan}
          actions={actions}
          onClose={() => setPhase({ kind: 'idle' })}
        />
      ) : null}
    </section>
  );
}
