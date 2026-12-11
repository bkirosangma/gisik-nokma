import { ReplicaGapError, type DataSource } from '@gisik-nokma/app-core';
import type { DecidePlanRead, FlowRead } from '@gisik-nokma/domain';
import type { ActionResult } from './inspector-actions.js';
import { NEEDS_CONNECTION } from './step-actions.js';

export type DecidePreview = { ok: true; plan: DecidePlanRead } | { ok: false; message: string };

/** Choosing, changing or clearing a Decision's outcome (DC-6, PS-6): ask what it would move, then write it. */
export type DecideActions = {
  /** What choosing `outcome` (`null` clears) would move, for this person. A refusal comes back as a sentence. */
  previewDecide(decisionId: string, outcome: string | null): Promise<DecidePreview>;
  /**
   * Files the choice. `closeStarted` are the started tickets the person chose to close as Not taken. `finishStateId` is sent only when the
   * dry run asked where the Decision finishes (a finished state's id, or `null` to record the outcome only); unset, the server's default applies.
   */
  decide(decisionId: string, outcome: string | null, closeStarted: readonly string[], finishStateId?: string | null): Promise<ActionResult>;
};

const GONE = 'That decision is no longer in this flow.';

/**
 * `from` is always the outcome THIS read shows (`null` for none): if the Decision changed since the person looked, the server says
 * so (409) and the dialog keeps the sentence, instead of silently overwriting someone else's choice (the founding reopen rule).
 */
export function makeDecideActions(deps: { dataSource: DataSource; workspaceId: string; read: () => FlowRead | null }): DecideActions {
  const { dataSource, workspaceId } = deps;
  const failure = (cause: unknown, fallback: string): { ok: false; message: string } => ({
    ok: false,
    message: cause instanceof ReplicaGapError ? NEEDS_CONNECTION : cause instanceof Error ? cause.message : fallback,
  });
  return {
    async previewDecide(decisionId, outcome) {
      const node = deps.read()?.nodes.find((n) => n.id === decisionId);
      if (node === undefined) return { ok: false, message: GONE };
      try {
        const answer = await dataSource.query.previewDecide(workspaceId, decisionId, { outcome, from: node.outcome });
        return answer.ok ? { ok: true, plan: answer.plan } : { ok: false, message: answer.reason };
      } catch (cause) {
        return failure(cause, 'The choice could not be checked.');
      }
    },
    async decide(decisionId, outcome, closeStarted, finishStateId) {
      const node = deps.read()?.nodes.find((n) => n.id === decisionId);
      if (node === undefined) return { ok: false, message: GONE };
      try {
        const answer = await dataSource.query.decide(workspaceId, decisionId, {
          outcome,
          from: node.outcome,
          ...(closeStarted.length === 0 ? {} : { closeStarted: [...closeStarted] }),
          ...(finishStateId === undefined ? {} : { finishStateId }),
        });
        return answer.ok ? { ok: true } : { ok: false, message: answer.reason };
      } catch (cause) {
        return failure(cause, 'The choice could not be saved.');
      }
    },
  };
}
