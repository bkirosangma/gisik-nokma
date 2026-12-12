'use client';

import { useEffect, useMemo } from 'react';
import type { GraphSlotProps } from '@gisik-nokma/app-core';
import { useAppServices } from '../providers.js';
import { useActorLabels } from '../use-actor-labels.js';
import { createRuntime } from './runtime.js';
import { useFlow } from './use-flow.js';
import { useFlowActions } from './use-flow-actions.js';
import { useOpenNote } from './use-open-note.js';
import { WorkflowView } from './workflow-view.js';

/**
 * The Graph tab's Workflow view: the live read, the browser runtime (ELK Worker, camera, fonts), and the view. The runtime is
 * built once per mount and its Worker is ended with it.
 */
export function WorkflowPanel(props: GraphSlotProps) {
  const { dataSource } = useAppServices();
  const { read, error, reload } = useFlow(dataSource, props.workspaceId, props.ticketId);
  const actions = useFlowActions(read, props.workspaceId);
  const openNote = useOpenNote();
  const nameOf = useActorLabels([props.workspaceId]);
  const runtime = useMemo(() => createRuntime(), []);
  useEffect(() => () => runtime.dispose(), [runtime]);
  return <WorkflowView {...props} read={read} error={error} onRetry={reload} deps={runtime} actions={actions} onOpenNote={openNote} nameOf={nameOf} />;
}
