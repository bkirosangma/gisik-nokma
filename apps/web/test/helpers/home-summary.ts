import type { ClientStreamFrame, DataSource } from '@gisik-nokma/app-core';
import type { HomeResponse, HomeSummaryResponse } from '@gisik-nokma/domain';

/** Home's numbers as the scope summary serves them (WTG Part 4 T7): one workspace's `HomeResponse` is the one-workspace Everyone summary (29.306). */
export function summaryOf(home: HomeResponse, asOfSeq = 1): HomeSummaryResponse {
  return {
    generatedAt: home.generatedAt,
    asOf: { [home.workspaceId]: asOfSeq },
    workspaceIds: [home.workspaceId],
    dueSoonDays: { [home.workspaceId]: home.dueSoonDays },
    counts: home.counts,
    ids: home.ids,
  };
}

/** A stream the case can push frames into, per workspace: assign it to `services.dataSource.subscribe`. */
export function frameBus() {
  const subs = new Map<string, Set<(f: ClientStreamFrame) => void>>();
  const subscribe: DataSource['subscribe'] = (ws, _after, cb) => {
    const set = subs.get(ws) ?? new Set();
    set.add(cb);
    subs.set(ws, set);
    return () => { set.delete(cb); };
  };
  const push = (ws: string, f: ClientStreamFrame): void => { for (const cb of subs.get(ws) ?? []) cb(f); };
  return { subscribe, push };
}
export const eventFrame = (ws: string, workspaceSeq: number, type: string, entityId = 'T'): ClientStreamFrame =>
  ({ type: 'event', envelope: { type, workspaceId: ws, workspaceSeq, entity: { kind: 'ticket', id: entityId }, payload: {} } }) as unknown as ClientStreamFrame;
