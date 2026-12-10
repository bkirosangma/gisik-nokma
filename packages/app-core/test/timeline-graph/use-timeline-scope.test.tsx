// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TimelineEntry, TimelineFlowNode, TimelineIndexResponse } from '@gisik-nokma/domain';
import type { ClientStreamFrame, DataSource } from '../../src/data-source.js';
import { bumpReadEpoch } from '../../src/read-epoch.js';
import { useTimelineScope } from '../../src/timeline-graph/use-timeline-scope.js';

const node = (id: string, over: Partial<TimelineFlowNode> = {}): TimelineFlowNode => ({
  id, typeId: 'task', stateId: 'todo', category: 'open', closed: false, trashed: false, draft: false, parentId: null, isDecision: false, outcome: null, passes: [],
  notTaken: null, waitForAll: false, started: false, rounds: 1, periods: [], explicitStart: null, explicitDue: null, estimate: 2, reworkEstimate: null,
  initialStateId: 'todo', firstTerminalStateId: 'done', ...over,
});
const entry = (id: string, workspaceId: string, flowId: string | null, start: string, end: string): TimelineEntry => ({
  id, workspaceId, key: id, draft: false, kind: 'ticket', lane: 'P', pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId,
  segments: [{ start, end, pass: 1, type: 'planned' }],
});
/** W1: singleton S. W2: flow A -> B (A planned 10-05..10-06, B chained 10-07..10-08). */
const indexWithAsOf = (asOf: Record<string, number>, items?: TimelineEntry[]): TimelineIndexResponse => ({
  today: '2026-10-03',
  asOf,
  items: items ?? [entry('S', 'W1', null, '2026-10-20', '2026-10-21'), entry('A', 'W2', 'A', '2026-10-05', '2026-10-06'), entry('B', 'W2', 'A', '2026-10-07', '2026-10-08')],
  flows: [{ id: 'A', workspaceId: 'W2', truncated: false, nodes: [node('A', { explicitStart: '2026-10-05' }), node('B')], edges: [{ from: 'A', to: 'B', kind: 'leads_to', label: null }] }],
  tray: { count: 0 },
  truncated: null,
});
const index = (): TimelineIndexResponse => indexWithAsOf({ W1: 3, W2: 9 });
const frame = (ws: string, workspaceSeq: number, type: string, entityId: string, payload: Record<string, unknown>) =>
  ({ type: 'event', envelope: { type, workspaceId: ws, workspaceSeq, entity: { kind: 'ticket', id: entityId }, payload } }) as unknown as ClientStreamFrame;
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

function fake(opts: { firstAnswer?: Promise<TimelineIndexResponse | null> } = {}) {
  const subs = new Map<string, (f: ClientStreamFrame) => void>();
  let first = true;
  const answers: Array<() => Promise<TimelineIndexResponse | null>> = [];
  const getIndex = vi.fn(async (): Promise<TimelineIndexResponse | null> => {
    if (first && opts.firstAnswer !== undefined) { first = false; return opts.firstAnswer; }
    first = false;
    const next = answers.shift();
    return next === undefined ? index() : next();
  });
  const source = {
    query: { getTimelineIndex: getIndex, getTimelineChunk: vi.fn(async () => null), getTimelineTray: vi.fn(async () => null) },
    subscribe: (ws: string, _after: number, cb: (f: ClientStreamFrame) => void) => { subs.set(ws, cb); return () => { subs.delete(ws); }; },
  } as unknown as DataSource;
  return { source, subs, getIndex, answers };
}
const SCOPE = { workspaceIds: ['W1', 'W2'], projectIds: [], mine: false };

describe('29.310 useTimelineScope', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('29.310 events in the SECOND workspace: at or below asOf nothing; above it patch with no request, one debounced refetch on stale; no caught-up is ever sent; control: the first workspace behaves the same', async () => {
    const { source, subs, getIndex } = fake();
    const { result } = renderHook(() => useTimelineScope(source, SCOPE));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.status).toBe('ready');
    expect(getIndex).toHaveBeenCalledTimes(1);
    // at or below asOf (W2 = 9): a history replay or a late joiner's duplicate; the data already holds it
    act(() => {
      subs.get('W2')?.(frame('W2', 9, 'ticket.transitioned', 'A', {}));
      subs.get('W2')?.(frame('W2', 4, 'ticket.field_set', 'A', { fieldId: 'estimate', value: 9 }));
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(getIndex).toHaveBeenCalledTimes(1);
    const before = result.current.cache.items.find((e) => e.id === 'B')?.segments[0]?.start;
    // the seq-4 PATCH was not applied either (a gate that only held back stale events would pass the count above)
    expect(before).toBe(index().items.find((e) => e.id === 'B')?.segments[0]?.start);
    // above asOf: an estimate change on a member of W2's flow is patched, no request (and NO caught-up frame was ever delivered)
    act(() => { subs.get('W2')?.(frame('W2', 10, 'ticket.field_set', 'A', { fieldId: 'estimate', value: 6 })); });
    expect(result.current.cache.items.find((e) => e.id === 'B')?.segments[0]?.start).not.toBe(before);
    expect(getIndex).toHaveBeenCalledTimes(1);
    // two state events inside the window: ONE refetch, 400 ms after the first
    act(() => {
      subs.get('W2')?.(frame('W2', 11, 'ticket.transitioned', 'A', {}));
      subs.get('W2')?.(frame('W2', 12, 'ticket.closed', 'B', {}));
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(399); });
    expect(getIndex).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(2); });
    expect(getIndex).toHaveBeenCalledTimes(2);
    // control: W1 (asOf 3) behaves the same, with its own head
    act(() => { subs.get('W1')?.(frame('W1', 3, 'ticket.transitioned', 'S', {})); }); // at its head: nothing
    await act(async () => { await vi.advanceTimersByTimeAsync(401); });
    expect(getIndex).toHaveBeenCalledTimes(2);
    act(() => { subs.get('W1')?.(frame('W1', 4, 'ticket.transitioned', 'S', {})); });
    await act(async () => { await vi.advanceTimersByTimeAsync(401); });
    expect(getIndex).toHaveBeenCalledTimes(3);
  });

  it('29.310 events that arrive BEFORE the first answer: newer than its asOf cause exactly one refetch after it, older cause none', async () => {
    const gate = deferred<TimelineIndexResponse | null>(); // the first getTimelineIndex waits on it
    const { source, subs, getIndex } = fake({ firstAnswer: gate.promise });
    renderHook(() => useTimelineScope(source, SCOPE));
    act(() => {
      subs.get('W2')?.(frame('W2', 8, 'ticket.transitioned', 'A', {}));
      subs.get('W2')?.(frame('W2', 10, 'ticket.transitioned', 'A', {}));
    });
    await act(async () => { gate.resolve(indexWithAsOf({ W1: 3, W2: 9 })); await vi.advanceTimersByTimeAsync(401); });
    expect(getIndex).toHaveBeenCalledTimes(2); // seq 10 > 9
    // control: the same early event at or below asOf asks for nothing
    const g2 = deferred<TimelineIndexResponse | null>();
    const second = fake({ firstAnswer: g2.promise });
    renderHook(() => useTimelineScope(second.source, SCOPE));
    act(() => { second.subs.get('W2')?.(frame('W2', 8, 'ticket.transitioned', 'A', {})); });
    await act(async () => { g2.resolve(indexWithAsOf({ W1: 3, W2: 9 })); await vi.advanceTimersByTimeAsync(1_000); });
    expect(second.getIndex).toHaveBeenCalledTimes(1);
  });

  it('29.312 a workspace that becomes unreadable is dropped without an error; null is empty, not an error; scope-revoked refetches once; control: a thrown read is error with the items held', async () => {
    const { source, subs, getIndex, answers } = fake();
    const { result } = renderHook(() => useTimelineScope(source, SCOPE));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.cache.items.some((e) => e.workspaceId === 'W2')).toBe(true);
    // a scope-revoked frame (no sequence) refetches once, 400 ms later
    const calls = getIndex.mock.calls.length;
    answers.push(async () => index());
    act(() => { subs.get('W2')?.({ type: 'scope-revoked', workspaceId: 'W2' } as ClientStreamFrame); });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(getIndex).toHaveBeenCalledTimes(calls);
    await act(async () => { await vi.advanceTimersByTimeAsync(401); });
    expect(getIndex).toHaveBeenCalledTimes(calls + 1);
    expect(result.current.status).toBe('ready');
    // second answer omits every item of W2
    answers.push(async () => indexWithAsOf({ W1: 3 }, [entry('S', 'W1', null, '2026-10-20', '2026-10-21')]));
    act(() => { result.current.reload(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.cache.items.some((e) => e.workspaceId === 'W2')).toBe(false);
    expect(result.current.status).toBe('ready');
    expect(result.current.error).toBeNull();
    // third answer is null: nothing readable
    answers.push(async () => null);
    act(() => { result.current.reload(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.status).toBe('empty');
    expect(result.current.error).toBeNull();
    // control: a thrown read is an error and the previous items stay
    const held = result.current.cache.items.map((e) => e.id);
    answers.push(async () => { throw new Error('boom'); });
    act(() => { result.current.reload(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('boom');
    expect(result.current.cache.items.map((e) => e.id)).toEqual(held);
  });

  it('29.312 an answer that lands after the read epoch moved (a sign-out) is dropped; control: the same answer without the bump lands', async () => {
    const gate = deferred<TimelineIndexResponse | null>();
    const { source } = fake({ firstAnswer: gate.promise });
    const { result } = renderHook(() => useTimelineScope(source, SCOPE));
    bumpReadEpoch();
    await act(async () => { gate.resolve(index()); await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.status).toBe('loading');
    expect(result.current.cache.items).toEqual([]);
    const g2 = deferred<TimelineIndexResponse | null>();
    const second = fake({ firstAnswer: g2.promise });
    const r2 = renderHook(() => useTimelineScope(second.source, SCOPE));
    await act(async () => { g2.resolve(index()); await vi.advanceTimersByTimeAsync(0); });
    expect(r2.result.current.status).toBe('ready');
  });

  it('29.310 a patched event notifies subscribers once (the hook\'s version moves by one)', async () => {
    const { source, subs } = fake();
    const { result } = renderHook(() => useTimelineScope(source, SCOPE));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const v = result.current.version;
    act(() => { subs.get('W2')?.(frame('W2', 10, 'ticket.field_set', 'A', { fieldId: 'estimate', value: 6 })); });
    expect(result.current.version).toBe(v + 1);
  });

  it('29.310 a window in flight for the scope just left does not block the same window of the new scope', async () => {
    const { source } = fake();
    const chunk = source.query.getTimelineChunk as unknown as ReturnType<typeof vi.fn>;
    const gate = deferred<null>();
    chunk.mockImplementationOnce(() => gate.promise);
    const { result, rerender } = renderHook(({ s }) => useTimelineScope(source, s), { initialProps: { s: SCOPE } });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    act(() => { result.current.loadWindow('2026-10-05', '2026-10-05'); });
    expect(chunk).toHaveBeenCalledTimes(1);
    rerender({ s: { workspaceIds: ['W2'], projectIds: [], mine: false } });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    act(() => { result.current.loadWindow('2026-10-05', '2026-10-05'); });
    expect(chunk).toHaveBeenCalledTimes(2); // control: the same scope twice would stay at 1
    act(() => { result.current.loadWindow('2026-10-05', '2026-10-05'); });
    expect(chunk).toHaveBeenCalledTimes(2);
  });
});
