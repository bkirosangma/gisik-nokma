'use client';

import { useState } from 'react';
import { draftBanner } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead } from '@gisik-nokma/domain';
import { Button } from '@gisik-nokma/ui';
import type { PublishOutcome } from './step-actions.js';

/**
 * WG-6, CR-3: "3 drafts in this flow. Only you can see them. Publishing makes every draft a Backlog ticket." and one action that
 * publishes all of them or none. Not drawn when the viewer has no drafts here. A refusal names the draft and stays until the next try.
 */
export function PublishFlowBanner({ read, onPublish }: { read: FlowRead; onPublish: () => Promise<PublishOutcome> }) {
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  if (read.draftCount === 0) return null;
  const { lead, rest } = draftBanner(read.draftCount);
  const publish = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setRefusal(null);
    const outcome = await onPublish();
    setBusy(false);
    if (!outcome.ok) setRefusal(outcome.message);
  };
  return (
    <section className="gn-wf-banner" aria-label="Drafts in this flow">
      <p className="gn-wf-banner__text">
        <strong>{lead}</strong> {rest}
      </p>
      <Button variant="primary" disabled={busy} onClick={() => void publish()}>
        Publish flow
      </Button>
      {refusal === null ? null : (
        <p className="gn-wf-inspector__error gn-wf-banner__refusal" role="alert">
          {refusal}
        </p>
      )}
    </section>
  );
}
