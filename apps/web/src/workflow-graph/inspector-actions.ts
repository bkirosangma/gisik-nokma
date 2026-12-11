import type { DataSource } from '@gisik-nokma/app-core';
import { relabelEvents, removeLinkEvents, restoreLinkEvents, reworkEstimateEvent, waitForAllEvent, type LinkRef } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead, IngestResult, SubmittedEvent } from '@gisik-nokma/domain';

/** What a write answers: done (with an undo for a removal), or the sentence to show where the person acted. */
export type ActionResult = { ok: true; undo?: () => Promise<ActionResult> } | { ok: false; message: string };

/** The inspector's writes (WG-3). Each is a few events through `dataSource.ingest`; the live read shows the result. */
export type InspectorActions = {
  setWaitForAll(ticketId: string, on: boolean): Promise<ActionResult>;
  setReworkEstimate(ticketId: string, days: number | null): Promise<ActionResult>;
  relabel(edgeId: string, next: string | null): Promise<ActionResult>;
  removeLink(edgeId: string): Promise<ActionResult>;
};

type Make = (seed: Pick<SubmittedEvent, 'workspaceId' | 'entity' | 'type' | 'payload'>) => SubmittedEvent;

/** The first thing wrong in a batch of answers, as a sentence; `null` when every event committed. */
export function refusalOf(results: readonly IngestResult[], sent: number): string | null {
  for (const result of results) {
    if (result.status === 'refused') return result.reason;
    if (result.status === 'invalid') return result.message;
  }
  return results.length < sent ? 'The server did not answer this change.' : null;
}

/** Send events and turn the answer, or a transport failure, into a result. Never throws. */
export async function send(dataSource: DataSource, events: SubmittedEvent[]): Promise<{ ok: true } | { ok: false; message: string; results: IngestResult[] }> {
  try {
    const results = await dataSource.ingest(events);
    const message = refusalOf(results, events.length);
    return message === null ? { ok: true } : { ok: false, message, results };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : 'The change could not be sent.', results: [] };
  }
}

export function makeInspectorActions(deps: { dataSource: DataSource; make: Make; workspaceId: string; read: () => FlowRead | null }): InspectorActions {
  const { dataSource, make, workspaceId } = deps;

  const linkOf = (edgeId: string): LinkRef | null => {
    const read = deps.read();
    const edge = read?.edges.find((e) => e.id === edgeId && e.kind === 'leads_to');
    if (read === undefined || read === null || edge === undefined) return null;
    const source = read.nodes.find((n) => n.id === edge.from);
    const target = read.nodes.find((n) => n.id === edge.to);
    if (source === undefined || target === undefined) return null;
    return { source: { id: source.id, draft: source.draft }, target: { id: target.id, draft: target.draft }, label: edge.label };
  };
  const gone: ActionResult = { ok: false, message: 'That link is no longer in this flow.' };

  const asResult = async (events: SubmittedEvent[]): Promise<ActionResult> => {
    const sent = await send(dataSource, events);
    return sent.ok ? { ok: true } : { ok: false, message: sent.message };
  };

  return {
    setWaitForAll: (ticketId, on) => asResult([waitForAllEvent(make, workspaceId, ticketId, on)]),
    setReworkEstimate: (ticketId, days) => asResult([reworkEstimateEvent(make, workspaceId, ticketId, days)]),
    async relabel(edgeId, next) {
      const link = linkOf(edgeId);
      if (link === null) return gone;
      const sent = await send(dataSource, relabelEvents(make, workspaceId, link, next));
      if (sent.ok) return { ok: true };
      // The remove committed and the add was refused: put the old link back, so a refused rename never deletes a branch.
      if (sent.results[0]?.status === 'committed') {
        const back = await send(dataSource, restoreLinkEvents(make, workspaceId, link));
        if (!back.ok) return { ok: false, message: `${sent.message} The old link could not be put back: ${back.message}` };
      }
      return { ok: false, message: sent.message };
    },
    async removeLink(edgeId) {
      const link = linkOf(edgeId);
      if (link === null) return gone;
      const sent = await send(dataSource, removeLinkEvents(make, workspaceId, link));
      if (!sent.ok) return { ok: false, message: sent.message };
      return { ok: true, undo: () => asResult(restoreLinkEvents(make, workspaceId, link)) };
    },
  };
}
