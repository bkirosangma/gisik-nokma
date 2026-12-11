import { useMemo, useRef } from 'react';
import { makeSubmittedFactory } from '@gisik-nokma/app-core';
import type { FlowRead } from '@gisik-nokma/domain';
import { useAppServices, useCurrentUser } from '../providers.js';
import type { FlowActions } from './flow-actions.js';
import { makeDecideActions } from './decide-actions.js';
import { makeInspectorActions, type ActionResult } from './inspector-actions.js';
import { makeStepActions } from './step-actions.js';

const SIGNED_OUT = { ok: false as const, message: 'Sign in again to make changes.' };
const refuse = async (): Promise<ActionResult> => SIGNED_OUT;

/**
 * Every write the Workflow view can make, built once per signed-in user and workspace. It reads the CURRENT flow through a ref
 * (a write names an edge by id, and the flow moves under it). Later tasks widen the object they return; none builds its own.
 */
export function useFlowActions(read: FlowRead | null, workspaceId: string): FlowActions {
  const { dataSource } = useAppServices();
  const user = useCurrentUser();
  const latest = useRef(read);
  latest.current = read;
  const userId = user?.id ?? null;
  return useMemo(() => {
    if (userId === null) {
      return {
        setWaitForAll: refuse,
        setReworkEstimate: refuse,
        relabel: refuse,
        removeLink: refuse,
        createStep: refuse,
        addLink: refuse,
        publishFlow: async () => ({ ok: false as const, message: SIGNED_OUT.message }),
        previewDecide: async () => ({ ok: false as const, message: SIGNED_OUT.message }),
        decide: refuse,
      };
    }
    const deps = { dataSource, make: makeSubmittedFactory({ actorId: userId, origin: 'web' }), workspaceId, read: () => latest.current };
    return { ...makeInspectorActions(deps), ...makeStepActions(deps), ...makeDecideActions(deps) };
  }, [dataSource, userId, workspaceId]);
}
