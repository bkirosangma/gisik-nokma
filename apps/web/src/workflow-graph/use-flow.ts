import { useLiveQuery } from '@gisik-nokma/app-core';
import type { DataSource } from '@gisik-nokma/app-core';
import type { FlowRead } from '@gisik-nokma/domain';

/**
 * The ticket's flow, live: re-read (debounced) whenever the workspace stream says something changed, which is how a promotion, a
 * settle or a new link reaches the open graph (WG-5). Online only (D-W3-8): offline, `getFlow` rejects by name and the view shows
 * that as an error with a retry.
 */
export function useFlow(dataSource: DataSource, workspaceId: string, ticketId: string): { read: FlowRead | null; error: string | null; reload: () => void } {
  const live = useLiveQuery(dataSource, workspaceId, `flow:${ticketId}`, () => dataSource.query.getFlow(workspaceId, ticketId), { cacheKey: `flow:${ticketId}` });
  return { read: live.data, error: live.error, reload: live.reload };
}
