import { HttpError, type HttpClient } from './http.js';
import type { DecideRefusalRead, DecideRequest, DecideResult, PreviewDecideResult } from '../data-source.js';
import { asRecord } from '../wire-readers.js';
import { mapDecideFiled, mapDecidePlan, mapDecideRefusal } from './mappers.js';

/**
 * The Decide door's two members of `DataSourceQuery`. A refusal the route words is an ANSWER (the confirmation shows it); every
 * other failure (a 401, a 500, a body that is not a refusal) is thrown, as for every other door.
 */
export function decideDoor(http: HttpClient): {
  previewDecide(workspaceId: string, ticketId: string, request: DecideRequest): Promise<PreviewDecideResult>;
  decide(workspaceId: string, ticketId: string, request: DecideRequest): Promise<DecideResult>;
} {
  const post = async <T>(workspaceId: string, ticketId: string, body: Record<string, unknown>, read: (raw: unknown) => T): Promise<T | DecideRefusalRead> => {
    try {
      return read(await http.post(`/v1/workspaces/${workspaceId}/tickets/${ticketId}/decide`, body));
    } catch (cause) {
      if (cause instanceof HttpError) {
        const refusal = mapDecideRefusal(cause.status, cause.body);
        if (refusal !== null) return refusal;
      }
      throw cause;
    }
  };
  return {
    previewDecide: (workspaceId, ticketId, request) =>
      post(workspaceId, ticketId, { ...request, dryRun: true }, (raw): PreviewDecideResult => ({ ok: true, plan: mapDecidePlan(asRecord(raw, 'decide response')['plan']) })),
    decide: (workspaceId, ticketId, request) => post(workspaceId, ticketId, { ...request }, (raw): DecideResult => ({ ok: true, ...mapDecideFiled(raw) })),
  };
}
