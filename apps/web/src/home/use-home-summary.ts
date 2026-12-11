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
  // The answer is held WITH the scope key it answered: a different key reads as loading, so a failed read for a new scope never shows the previous
  // scope's counts as current (FIX 1). The last good numbers survive only while the key is unchanged.
  type Held = { key: string; summary: HomeSummaryResponse | null; empty: boolean; error: string | null };
  const [held, setHeld] = useState<Held | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const issued = useRef(0);
  const asOfRef = useRef<Readonly<Record<string, number>> | null>(null);
  const feed = useRef<ScopeFeed | null>(null);
  const scheduleRef = useRef<() => void>(() => undefined);
  const key = scopeKey(scope);
  const reload = useCallback(() => {
    const mine = (issued.current += 1);
    const asked = scopeKey(scopeRef.current);
    source.query.getHomeSummary(scopeRef.current).then(
      (r) => {
        if (mine !== issued.current) return;
        setHeld({ key: asked, summary: r, empty: r === null, error: null });
        asOfRef.current = r === null ? {} : r.asOf; // nothing readable: no workspace's events matter
        if (r !== null && feed.current?.missedSince(r.asOf) === true) scheduleRef.current();
      },
      (cause: unknown) => {
        if (mine !== issued.current) return;
        const error = cause instanceof Error ? cause.message : String(cause);
        // The last good numbers (and their asOf) stay for the SAME key; a new key has none, so its failure is shown as a failure.
        setHeld((h) => (h !== null && h.key === asked ? { ...h, error } : { key: asked, summary: null, empty: false, error }));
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
  const now = held !== null && held.key === key ? held : null;
  return { summary: now?.summary ?? null, empty: now?.empty ?? false, failed: now?.error != null, error: now?.error ?? null, reload };
}
