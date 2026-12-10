import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { DataSource } from '../data-source.js';
import { readEpoch } from '../read-epoch.js';
import { addDays, chunkStart } from './days.js';
import { ScopeCache } from './scope-cache.js';
import { subscribeScope, type ScopeFeed } from './scope-feed.js';
import { scopeKey, type ScopeArg } from './scope.js';

export type ScopeStatus = 'loading' | 'ready' | 'empty' | 'error';
export type UseTimelineScope = {
  status: ScopeStatus;
  error: string | null;
  cache: ScopeCache;
  version: number;
  reload: () => void;
  loadWindow: (from: string, to: string) => void;
  loadMoreTray: () => void;
};

/**
 * ONE subscription per workspace in the scope (Review Focus 1: `useLiveQuery` subscribes a single `workspaceId`), gated by the index's `asOf`
 * (`subscribeScope`, D-W4-23). `patch` events are applied to the cache at once; `stale` ones schedule ONE refetch `debounceMs` later, however many arrive.
 * An answer that lands after the read epoch moved (a sign-out or a different person) is dropped, as `useLiveQuery` drops it: the cache is memory-only
 * and per scope, so nothing of one person's answer can reach the next.
 */
export function useTimelineScope(source: DataSource, scope: ScopeArg, opts: { debounceMs?: number } = {}): UseTimelineScope {
  const debounceMs = opts.debounceMs ?? 400;
  const key = scopeKey(scope);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cache = useMemo(() => new ScopeCache(), [key]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const [status, setStatus] = useState<ScopeStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const issued = useRef(0);
  const version = useSyncExternalStore(cache.subscribe, cache.version, cache.version);

  const feed = useRef<ScopeFeed | null>(null);
  const scheduleRef = useRef<() => void>(() => undefined);

  const reload = useCallback(() => {
    const mine = (issued.current += 1);
    const askedEpoch = readEpoch();
    const current = (): boolean => mine === issued.current && askedEpoch === readEpoch();
    source.query.getTimelineIndex(scopeRef.current).then(
      (resp) => {
        if (!current()) return; // an older answer never overwrites a newer one (useLiveQuery's issue order), nor one from another person
        if (resp === null) {
          setStatus('empty');
          setError(null);
          return;
        }
        cache.applyIndex(resp);
        setStatus('ready');
        setError(null);
        if (feed.current?.missedSince(resp.asOf) === true) scheduleRef.current(); // news arrived before this answer and is newer than it
      },
      (cause: unknown) => {
        if (!current()) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setStatus('error'); // whatever is drawn stays (HM-7)
      },
    );
  }, [source, cache]);

  // The subscription is opened BEFORE the first read is issued, so an event committed between the server's `asOf` cut and our join is still seen.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (): void => {
      if (timer !== null) return; // ONE refetch per window, however many events arrive inside it
      timer = setTimeout(() => {
        timer = null;
        reload();
      }, debounceMs);
    };
    scheduleRef.current = schedule;
    const f = subscribeScope(
      source,
      scope.workspaceIds,
      () => cache.asOf,
      (frame) => {
        if (frame.type !== 'event') {
          cache.markStale();
          schedule();
          return;
        }
        const e = frame.envelope;
        const result = cache.applyEvent({ type: e.type, entityId: e.entity.id, payload: e.payload as Record<string, unknown> });
        if (result === 'stale') schedule();
      },
    );
    feed.current = f;
    return () => {
      if (timer !== null) clearTimeout(timer);
      f.stop();
      feed.current = null;
      scheduleRef.current = () => undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, cache, key, reload, debounceMs]);

  useEffect(() => {
    setStatus('loading');
    setError(null);
    reload();
  }, [key, reload]);

  const inFlight = useRef(new Set<string>());
  const loadWindow = useCallback(
    (from: string, to: string) => {
      const windows: { from: string; to: string }[] = [];
      for (let s = chunkStart(from); s <= to; s = addDays(s, 28)) windows.push({ from: s, to: addDays(s, 27) });
      const askedEpoch = readEpoch();
      for (const w of cache.missing(windows)) {
        const k = `${key}|${w.from}`; // per scope: an in-flight window of the scope just left must not block the same window of this one
        if (inFlight.current.has(k)) continue;
        inFlight.current.add(k);
        const page = (cursor?: string): void => {
          source.query.getTimelineChunk(scopeRef.current, w, cursor).then(
            (resp) => {
              if (resp === null || askedEpoch !== readEpoch()) {
                inFlight.current.delete(k);
                return;
              }
              const last = resp.nextCursor === null;
              cache.applyChunk(w, resp, last);
              if (last) inFlight.current.delete(k);
              else page(resp.nextCursor ?? undefined);
            },
            () => {
              inFlight.current.delete(k);
            },
          );
        };
        page();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source, cache, key],
  );

  const loadMoreTray = useCallback(() => {
    if (!cache.hasMoreTray) return;
    const askedEpoch = readEpoch();
    source.query.getTimelineTray(scopeRef.current, cache.nextTrayCursor()).then(
      (r) => {
        if (r !== null && askedEpoch === readEpoch()) cache.applyTray(r);
      },
      () => undefined,
    );
  }, [source, cache]);

  return { status, error, cache, version, reload, loadWindow, loadMoreTray };
}
