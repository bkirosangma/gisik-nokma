import { useCallback, useEffect, useRef, useState } from 'react';
import type { HomeSummaryResponse } from '@gisik-nokma/domain';
import type { DataSource } from '@gisik-nokma/app-core';
import { classifyEvent, scopeKey, subscribeScope, type ScopeArg, type ScopeFeed } from '@gisik-nokma/app-core/timeline-graph';

/**
 * The six numbers of the scope. Live like the timeline: `subscribeScope` gates every event against the answer's `asOf` (D-W4-23), so a cursor-0
 * replay or a late-joined room costs nothing, and news that arrives before the first answer but is newer than it costs exactly one refetch.
 * `error` is the last failure's message (Home's expired-session check reads it, as it read `useLiveQuery`'s).
 */
export function useHomeSummary(
  source: DataSource,
  scope: ScopeArg,
  debounceMs = 400,
): { summary: HomeSummaryResponse | null; empty: boolean; failed: boolean; error: string | null; reload: () => void } {
  const [summary, setSummary] = useState<HomeSummaryResponse | null>(null);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const issued = useRef(0);
  const asOfRef = useRef<Readonly<Record<string, number>> | null>(null);
  const feed = useRef<ScopeFeed | null>(null);
  const scheduleRef = useRef<() => void>(() => undefined);
  const key = scopeKey(scope);
  const reload = useCallback(() => {
    const mine = (issued.current += 1);
    source.query.getHomeSummary(scopeRef.current).then(
      (r) => {
        if (mine !== issued.current) return;
        setError(null);
        setEmpty(r === null);
        setSummary(r);
        asOfRef.current = r === null ? {} : r.asOf; // nothing readable: no workspace's events matter
        if (r !== null && feed.current?.missedSince(r.asOf) === true) scheduleRef.current();
      },
      (cause: unknown) => {
        if (mine === issued.current) setError(cause instanceof Error ? cause.message : String(cause)); // the last good numbers (and their asOf) stay
      },
    );
  }, [source]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    asOfRef.current = null; // a new scope holds no answer yet
    const schedule = (): void => {
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        reload();
      }, debounceMs);
    };
    scheduleRef.current = schedule;
    const f = subscribeScope(
      source,
      scopeRef.current.workspaceIds,
      () => asOfRef.current,
      (frame) => {
        if (frame.type === 'event' && classifyEvent(frame.envelope.type) === 'ignore') return;
        schedule();
      },
    );
    feed.current = f;
    return () => {
      if (timer !== null) clearTimeout(timer);
      f.stop();
      feed.current = null;
      scheduleRef.current = () => undefined;
    };
  }, [source, key, reload, debounceMs]);
  useEffect(() => {
    reload(); // after the subscription effect: the join precedes the read
  }, [key, reload]);
  return { summary, empty, failed: error !== null, error, reload };
}
