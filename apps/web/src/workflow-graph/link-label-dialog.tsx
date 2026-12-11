'use client';

import { useId, useState } from 'react';
import { addLinkProblem } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead } from '@gisik-nokma/domain';
import { Button, Dialog } from '@gisik-nokma/ui';

/** WG-4: a link dragged out of a Decision needs the branch's name before it is sent. */
export function LinkLabelDialog({ read, fromId, toId, onSubmit, onCancel }: { read: FlowRead; fromId: string; toId: string; onSubmit: (label: string) => void; onCancel: () => void }) {
  const [label, setLabel] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const save = (): void => {
    const found = addLinkProblem(read, fromId, toId, label);
    if (found !== null) {
      setProblem(found);
      return;
    }
    onSubmit(label.trim());
  };
  return (
    <Dialog
      open
      title="Name this branch"
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            Add link
          </Button>
        </>
      }
    >
      <div className="gn-wf-form__field">
        <label htmlFor={id} className="gn-wf-inspector__heading">
          Outcome label
        </label>
        <input
          id={id}
          className="gn-wf-input"
          autoFocus
          value={label}
          aria-invalid={problem === null ? undefined : true}
          onChange={(event) => setLabel(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') save();
          }}
        />
        {problem === null ? null : (
          <span className="gn-wf-inspector__error" role="alert">
            {problem}
          </span>
        )}
      </div>
    </Dialog>
  );
}
