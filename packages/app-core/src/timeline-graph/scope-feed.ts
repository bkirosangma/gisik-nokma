import type { ClientStreamFrame, DataSource, Unsubscribe } from '../data-source.js';

export type ScopeFeed = {
  stop: Unsubscribe;
  /**
   * Call once with the `asOf` of an answer that just landed. True when a frame NEWER than it arrived before any answer was held
   * (so the answer may be missing it): the caller schedules one refetch. Consumes what it counted.
   */
  missedSince(asOf: Readonly<Record<string, number>>): boolean;
};

/**
 * One subscription per workspace of the scope (Review Focus 1). It never waits for `caught-up`: rooms are shared per workspace, and a later
 * subscriber to an existing room gets no replay and no `caught-up` (`online/stream.ts`). Instead each event is judged against `getAsOf()`,
 * the stream head the held data is consistent with: at or below it the data already contains it (a cursor-0 replay, a duplicate), above it is news.
 * `purge`, `refresh`, `scope-revoked` and `reach-granted` carry no sequence; they are news whenever data is held.
 * Before any answer is held nothing is delivered; the newest sequence per workspace is remembered for `missedSince`.
 */
export function subscribeScope(
  source: Pick<DataSource, 'subscribe'>,
  workspaceIds: readonly string[],
  getAsOf: () => Readonly<Record<string, number>> | null,
  onFrame: (frame: ClientStreamFrame, workspaceId: string) => void,
): ScopeFeed {
  const seen = new Map<string, number>();
  const stops = workspaceIds.map((ws) =>
    source.subscribe(ws, 0, (frame) => {
      const isEvent = frame.type === 'event';
      const news = isEvent || frame.type === 'purge' || frame.type === 'refresh' || frame.type === 'scope-revoked' || frame.type === 'reach-granted';
      if (!news) return; // caught-up, error
      const seq = isEvent ? frame.envelope.workspaceSeq : Number.POSITIVE_INFINITY;
      const asOf = getAsOf();
      if (asOf === null) {
        seen.set(ws, Math.max(seen.get(ws) ?? 0, seq));
        return;
      }
      const head = asOf[ws];
      if (head === undefined) return; // a workspace the answer does not cover (unreadable): nothing of it is drawn
      if (seq <= head) return;
      onFrame(frame, ws);
    }),
  );
  return {
    stop: () => {
      for (const stop of stops) stop();
    },
    missedSince(asOf) {
      let missed = false;
      for (const [ws, seq] of seen) {
        const head = asOf[ws];
        if (head !== undefined && seq > head) missed = true;
      }
      seen.clear();
      return missed;
    },
  };
}
