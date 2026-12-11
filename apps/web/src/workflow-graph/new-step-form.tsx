'use client';

import { useId, useState, type ReactElement } from 'react';
import { EMPTY_STEP_FORM, stepFormHelper, stepFormTitle, validateStep, type StepForm, type StepProblems, type StepValue } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowNodeRead, FlowRead } from '@gisik-nokma/domain';
import { Button, Dialog } from '@gisik-nokma/ui';
import type { ActionResult } from './inspector-actions.js';

export type NewStepFormProps = {
  read: FlowRead;
  source: FlowNodeRead;
  /** Resolves when the step was created; a refusal comes back as the sentence to show and the form stays open. */
  onSubmit: (value: StepValue) => Promise<ActionResult>;
  onCancel: () => void;
};

/**
 * CR-1, the mockup's "New draft after GN-150". It is a dialog, not the mockup's popover: the stage exposes no screen position for a
 * node, and a dialog is also the one path that works by keyboard and on a phone (D-W3-32). On a Decision source it asks the outcome
 * label first. A step made here is always a draft (CR-2).
 */
export function NewStepForm({ read, source, onSubmit, onCancel }: NewStepFormProps) {
  const [form, setForm] = useState<StepForm>(EMPTY_STEP_FORM);
  const [problems, setProblems] = useState<StepProblems>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const set = <K extends keyof StepForm>(key: K, value: StepForm[K]): void => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (): Promise<void> => {
    if (busy) return;
    const checked = validateStep(form, source, read);
    if (!checked.ok) {
      setProblems(checked.problems);
      return;
    }
    setProblems({});
    setRefusal(null);
    setBusy(true);
    const result = await onSubmit(checked.value);
    setBusy(false);
    if (result.ok) onCancel();
    else setRefusal(result.message);
  };

  return (
    <Dialog
      open
      title={stepFormTitle(source)}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" type="submit" form={formId} disabled={busy}>
            Create draft
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="gn-wf-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {source.kind === 'decision' ? (
          <Field label="Outcome label" problem={problems.label} helper="The name of the branch this step is on, such as Yes or No.">
            {(control) => <input className="gn-wf-input" {...control} value={form.label} onChange={(event) => set('label', event.target.value)} />}
          </Field>
        ) : null}
        <Field label="Title" problem={problems.title}>
          {(control) => <input className="gn-wf-input" {...control} autoFocus value={form.title} onChange={(event) => set('title', event.target.value)} />}
        </Field>
        <fieldset className="gn-wf-form__type">
          <legend>Type</legend>
          <label>
            <input type="radio" name={`${formId}-kind`} checked={form.kind === 'task'} onChange={() => set('kind', 'task')} /> Task
          </label>
          <label>
            <input type="radio" name={`${formId}-kind`} checked={form.kind === 'decision'} onChange={() => set('kind', 'decision')} /> Decision
          </label>
        </fieldset>
        <Field label="Estimate (days)" problem={problems.estimate} helper={stepFormHelper(source)}>
          {(control) => <input className="gn-wf-input" {...control} inputMode="numeric" value={form.estimate} onChange={(event) => set('estimate', event.target.value)} />}
        </Field>
        <div className="gn-wf-form__dates">
          <Field label="Start">
            {(control) => <input className="gn-wf-input" {...control} type="date" value={form.start} onChange={(event) => set('start', event.target.value)} />}
          </Field>
          <Field label="Due">
            {(control) => <input className="gn-wf-input" {...control} type="date" value={form.due} onChange={(event) => set('due', event.target.value)} />}
          </Field>
        </div>
        {refusal === null ? null : (
          <p className="gn-wf-inspector__error" role="alert">
            {refusal}
          </p>
        )}
      </form>
    </Dialog>
  );
}

type FieldControl = { id: string; 'aria-describedby': string | undefined; 'aria-invalid': true | undefined };

/** A label, the control it names, then the helper and the problem, both announced with the control and neither part of its name. */
function Field({ label, problem, helper, children }: { label: string; problem?: string | undefined; helper?: string; children: (control: FieldControl) => ReactElement }) {
  const id = useId();
  const described = [helper === undefined ? null : `${id}-helper`, problem === undefined ? null : `${id}-problem`].filter((x): x is string => x !== null).join(' ');
  return (
    <div className="gn-wf-form__field">
      <label htmlFor={id} className="gn-wf-inspector__heading">
        {label}
      </label>
      {children({ id, 'aria-describedby': described === '' ? undefined : described, 'aria-invalid': problem === undefined ? undefined : true })}
      {helper === undefined ? null : (
        <span id={`${id}-helper`} className="gn-wf-inspector__helper">
          {helper}
        </span>
      )}
      {problem === undefined ? null : (
        <span id={`${id}-problem`} className="gn-wf-inspector__error" role="alert">
          {problem}
        </span>
      )}
    </div>
  );
}
