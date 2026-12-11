import { useMemo, useRef } from 'react';
import { makeSubmittedFactory } from '@gisik-nokma/app-core';
import type { FlowRead } from '@gisik-nokma/domain';
import { useAppServices, useCurrentUser } from '../providers.js';
import { makeInspectorActions, type ActionResult, type InspectorActions } from './inspector-actions.js';

const SIGNED_OUT: ActionResult = { ok: false, message: 'Sign in again to make changes.' };
const refuse = async (): Promise<ActionResult> => SIGNED_OUT;

/**
 * Every write the Workflow view can make, built once per signed-in user and workspace. It reads the CURRENT flow through a ref
 * (a write names an edge by id, and the flow moves under it). Later tasks widen the object they return; none builds its own.
 */
export function useFlowActions(read: FlowRead | null, workspaceId: string): InspectorActions {
  const { dataSource } = useAppServices();
  const user = useCurrentUser();
  const latest = useRef(read);
  latest.current = read;
  const userId = user?.id ?? null;
  return useMemo(() => {
    if (userId === null) return { setWaitForAll: refuse, setReworkEstimate: refuse, relabel: refuse, removeLink: refuse };
    return makeInspectorActions({ dataSource, make: makeSubmittedFactory({ actorId: userId, origin: 'web' }), workspaceId, read: () => latest.current });
  }, [dataSource, userId, workspaceId]);
}
