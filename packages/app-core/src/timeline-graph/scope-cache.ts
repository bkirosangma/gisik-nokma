import type { TimelineChunkResponse, TimelineDetail, TimelineEntry, TimelineFlow, TimelineIndexResponse, TimelineTrayItem, TimelineTrayResponse } from '@gisik-nokma/domain';
import { applyInputEvent, type InputEvent, type PatchResult } from './live-patch.js';

/**
 * Everything the client holds for ONE scope: the index (always whole), the chunk details that have arrived, and the tray pages. Pure state plus a
 * version counter for `useSyncExternalStore`; no timers, no network, no clock (D-W4-6: `today` arrives with every index and from `setToday`).
 * Stale-while-revalidate: `applyIndex` replaces entries but KEEPS the details already held, so rows glide and titles do not flash.
 * Memory only: nothing here is written to a store, so a draft the server served to its author is gone with the tab (and the server never serves
 * anyone else's).
 */
export class ScopeCache {
  private listeners = new Set<() => void>();
  private version_ = 0;
  private index: TimelineIndexResponse | null = null;
  private details = new Map<string, TimelineDetail>();
  private resident = new Set<string>();
  private tray: TimelineTrayItem[] = [];
  private trayNext: string | null | undefined = undefined; // undefined: no page fetched yet
  private stale_ = false;

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  version = (): number => this.version_;
  private bump(): void {
    this.version_ += 1;
    for (const l of [...this.listeners]) l();
  }

  get today(): string { return this.index?.today ?? ''; }
  /** The stream head per workspace the held index is consistent with; `null` before the first answer (D-W4-23). Kept across `applyEvent` patches: they are newer than `asOf`, so the gate must not move. */
  get asOf(): Readonly<Record<string, number>> | null { return this.index?.asOf ?? null; }
  get items(): readonly TimelineEntry[] { return this.index?.items ?? []; }
  get flows(): readonly TimelineFlow[] { return this.index?.flows ?? []; }
  get truncated(): TimelineIndexResponse['truncated'] { return this.index?.truncated ?? null; }
  get trayCount(): number { return this.index?.tray.count ?? 0; }
  get trayItems(): readonly TimelineTrayItem[] { return this.tray; }
  get hasMoreTray(): boolean { return this.trayNext === undefined || this.trayNext !== null; }
  get isStale(): boolean { return this.stale_; }
  detail(id: string): TimelineDetail | undefined { return this.details.get(id); }

  applyIndex(resp: TimelineIndexResponse): void {
    const ids = new Set(resp.items.map((e) => e.id));
    for (const id of [...this.details.keys()]) if (!ids.has(id)) this.details.delete(id); // a ticket that left the scope takes its detail with it
    this.index = resp;
    this.resident.clear(); // chunks are re-fetched lazily; their old details stay on screen until replaced
    this.tray = [];
    this.trayNext = undefined;
    this.stale_ = false;
    this.bump();
  }
  markStale(): void {
    if (!this.stale_) {
      this.stale_ = true;
      this.bump();
    }
  }
  /** The 28-day windows in `windows` the cache does not hold. */
  missing(windows: readonly { from: string; to: string }[]): { from: string; to: string }[] {
    return windows.filter((w) => !this.resident.has(w.from));
  }
  applyChunk(window: { from: string; to: string }, resp: TimelineChunkResponse, lastPage: boolean): void {
    for (const d of resp.items) this.details.set(d.id, d);
    if (lastPage) this.resident.add(window.from);
    this.bump();
  }
  applyTray(resp: TimelineTrayResponse): void {
    this.tray = [...this.tray, ...resp.items];
    this.trayNext = resp.nextCursor;
    this.bump();
  }
  /** The cursor the server gave with the last tray page (not the last id: the server owns its keyset), `undefined` before the first page. */
  nextTrayCursor(): string | undefined { return this.trayNext ?? undefined; }

  /** A live event. Returns what happened so the caller can schedule a refetch on `stale`. */
  applyEvent(ev: InputEvent): PatchResult {
    if (this.index === null) return 'ignored';
    const { next, result } = applyInputEvent({ items: [...this.index.items], flows: [...this.index.flows], details: this.details }, ev, this.index.today);
    if (result === 'patched') {
      this.index = { ...this.index, items: next.items, flows: next.flows };
      this.details = next.details;
      this.bump();
    } else if (result === 'stale') this.markStale();
    return result;
  }

  /** IST midnight (D-W4-6): extend every OPEN actual segment (the last actual segment of an active ticket that ended on the old day) to the new day, and ask for a refetch. */
  setToday(day: string): void {
    if (this.index === null || this.index.today === day) return;
    const old = this.index.today;
    const items = this.index.items.map((e) => {
      if (e.category !== 'active') return e;
      const lastActual = [...e.segments].reverse().find((s) => s.type === 'actual');
      if (lastActual === undefined || lastActual.end !== old) return e;
      return { ...e, segments: e.segments.map((s) => (s === lastActual ? { ...s, end: day } : s)) };
    });
    this.index = { ...this.index, today: day, items };
    this.stale_ = true;
    this.bump();
  }
}
