import { ReplicaGapError, type DataSource } from '@gisik-nokma/app-core';
import { addLinkProblem, discardStepEvent, linkEventFor, newStepEvents, publishOrder, publishRefusalText, type StepValue } from '@gisik-nokma/app-core/workflow-graph';
import { newUlid, type FlowRead, type SubmittedEvent } from '@gisik-nokma/domain';
import { refusalOf, send, type ActionResult } from './inspector-actions.js';

export const NEEDS_CONNECTION = 'Needs a connection.';

export type PublishOutcome = { ok: true; published: number } | { ok: false; message: string };

/** Creating steps, linking existing tickets, and publishing the flow's drafts (CR-1 to CR-3). */
export type StepActions = {
  createStep(sourceId: string, value: StepValue): Promise<ActionResult>;
  addLink(sourceId: string, targetId: string, label: string | null): Promise<ActionResult>;
  publishFlow(): Promise<PublishOutcome>;
};

type Make = (seed: Pick<SubmittedEvent, 'workspaceId' | 'entity' | 'type' | 'payload'>) => SubmittedEvent;

export function makeStepActions(deps: { dataSource: DataSource; make: Make; workspaceId: string; read: () => FlowRead | null; newId?: () => string }): StepActions {
  const { dataSource, make, workspaceId } = deps;
  const newId = deps.newId ?? newUlid;
  const gone: ActionResult = { ok: false, message: 'That ticket is no longer in this flow.' };

  return {
    async createStep(sourceId, value) {
      const source = deps.read()?.nodes.find((n) => n.id === sourceId);
      if (source === undefined) return gone;
      const ticketId = newId();
      const events = newStepEvents(make, workspaceId, ticketId, value, source);
      let results;
      try {
        results = await dataSource.ingest(events);
      } catch (cause) {
        return { ok: false, message: cause instanceof Error ? cause.message : 'The step could not be created.' };
      }
      const message = refusalOf(results, events.length);
      if (message === null) return { ok: true };
      // D-W3-9: the draft committed and its link was refused: discard the orphan, so a refusal never leaves a draft behind.
      if (results[0]?.status === 'committed') await send(dataSource, [discardStepEvent(make, workspaceId, ticketId)]);
      return { ok: false, message };
    },

    async addLink(sourceId, targetId, label) {
      const read = deps.read();
      if (read === null) return gone;
      const problem = addLinkProblem(read, sourceId, targetId, label);
      if (problem !== null) return { ok: false, message: problem };
      const source = read.nodes.find((n) => n.id === sourceId)!;
      const target = read.nodes.find((n) => n.id === targetId)!;
      const sent = await send(dataSource, [linkEventFor(make, workspaceId, { source: { id: source.id, draft: source.draft }, target: { id: target.id, draft: target.draft } }, 'added', label)]);
      return sent.ok ? { ok: true } : { ok: false, message: sent.message };
    },

    async publishFlow() {
      const read = deps.read();
      if (read === null) return { ok: false, message: 'The flow is not loaded yet.' };
      const ids = publishOrder(read);
      if (ids.length === 0) return { ok: false, message: 'There are no drafts in this flow.' };
      try {
        const result = await dataSource.query.publishFlow(workspaceId, ids);
        if (result.ok) return { ok: true, published: result.published.length };
        return { ok: false, message: publishRefusalText(read, result) };
      } catch (cause) {
        if (cause instanceof ReplicaGapError) return { ok: false, message: NEEDS_CONNECTION };
        return { ok: false, message: cause instanceof Error ? cause.message : 'The flow could not be published.' };
      }
    },
  };
}
