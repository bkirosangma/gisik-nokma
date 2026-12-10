import { describe, expect, it } from 'vitest';
import type { TimelineDetail, TimelineEntry, TimelineIndexResponse } from '@gisik-nokma/domain';
import { ScopeCache } from '../../src/timeline-graph/scope-cache.js';

const entry = (id: string, over: Partial<TimelineEntry> = {}): TimelineEntry => ({
  id, workspaceId: 'W', key: id, draft: false, kind: 'ticket', lane: 'P', pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId: null,
  segments: [{ start: '2026-10-05', end: '2026-10-06', pass: 1, type: 'planned' }], ...over,
});
const index = (items: TimelineEntry[], over: Partial<TimelineIndexResponse> = {}): TimelineIndexResponse =>
  ({ today: '2026-10-03', asOf: { W: 5 }, items, flows: [], tray: { count: 0 }, truncated: null, ...over });
const detail = (id: string, title: string): TimelineDetail =>
  ({ id, title, stateId: 's', stateName: 'S', assigneeId: null, dueDate: null, basis: null, startsBeforePredecessor: false, round: 1, waitForAll: false, estimate: null, passes: null });
const win = { from: '2026-10-05', to: '2026-11-01' };

describe('29.310 ScopeCache', () => {
  it('29.310 ScopeCache keeps details across applyIndex for ids the new index still has; control: a detail of an id that left the scope is gone', () => {
    const c = new ScopeCache();
    c.applyIndex(index([entry('A'), entry('B')]));
    c.applyChunk(win, { items: [detail('A', 'Alpha'), detail('B', 'Beta')], nextCursor: null }, true);
    c.applyIndex(index([entry('A')]));
    expect(c.detail('A')?.title).toBe('Alpha');
    expect(c.detail('B')).toBeUndefined();
  });

  it('29.310 ScopeCache.missing honours resident windows; a middle page does not make a window resident; applyIndex makes every window missing again', () => {
    const c = new ScopeCache();
    c.applyIndex(index([entry('A')]));
    expect(c.missing([win])).toEqual([win]);
    c.applyChunk(win, { items: [detail('A', 'x')], nextCursor: 'C' }, false);
    expect(c.missing([win])).toEqual([win]);
    c.applyChunk(win, { items: [], nextCursor: null }, true);
    expect(c.missing([win])).toEqual([]);
    c.applyIndex(index([entry('A')]));
    expect(c.missing([win])).toEqual([win]);
  });

  it('29.310 ScopeCache tray pages append and carry the server\'s cursor; no more after a null cursor', () => {
    const c = new ScopeCache();
    c.applyIndex(index([], { tray: { count: 3 } }));
    expect(c.hasMoreTray).toBe(true);
    expect(c.nextTrayCursor()).toBeUndefined();
    const t = (id: string) => ({ id, workspaceId: 'W', projectId: 'P', key: id, title: id, draft: false, reason: 'no-dates' as const, reachedBy: null });
    c.applyTray({ items: [t('1'), t('2')], nextCursor: 'CUR' });
    expect(c.nextTrayCursor()).toBe('CUR');
    c.applyTray({ items: [t('3')], nextCursor: null });
    expect(c.trayItems.map((x) => x.id)).toEqual(['1', '2', '3']);
    expect(c.hasMoreTray).toBe(false);
  });

  it('29.310 ScopeCache.setToday extends an open actual segment and not a closed one, and marks stale', () => {
    const c = new ScopeCache();
    const open = entry('O', { category: 'active', segments: [{ start: '2026-10-01', end: '2026-10-03', pass: 1, type: 'actual' }] });
    const closed = entry('C', { category: 'active', segments: [{ start: '2026-10-01', end: '2026-10-02', pass: 1, type: 'actual' }] });
    c.applyIndex(index([open, closed]));
    c.setToday('2026-10-04');
    expect(c.today).toBe('2026-10-04');
    expect(c.items.find((e) => e.id === 'O')?.segments[0]?.end).toBe('2026-10-04');
    expect(c.items.find((e) => e.id === 'C')?.segments[0]?.end).toBe('2026-10-02');
    expect(c.isStale).toBe(true);
  });

  it('29.310 ScopeCache.applyEvent notifies subscribers once per patched event and never on an ignored one', () => {
    const c = new ScopeCache();
    c.applyIndex(index([entry('A', { flowId: 'A' }), entry('B', { flowId: 'A' })]));
    let n = 0;
    c.subscribe(() => { n += 1; });
    expect(c.applyEvent({ type: 'ticket.ranked', entityId: 'A', payload: {} })).toBe('ignored');
    expect(n).toBe(0);
    expect(c.applyEvent({ type: 'ticket.transitioned', entityId: 'A', payload: {} })).toBe('stale');
    expect(n).toBe(1);
    expect(c.isStale).toBe(true);
  });
});
