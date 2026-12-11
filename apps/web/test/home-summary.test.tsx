import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientStreamFrame, DataSource } from '@gisik-nokma/app-core';
import type { HomeSummaryResponse } from '@gisik-nokma/domain';
import { dueSoonLabel, toNumbersData } from '../src/home/home-copy.js';
import { HomeNumbers } from '../src/home/home-numbers.js';
import { toScopeArg, defaultScope } from '../src/home/home-scope.js';
import { useHomeSummary } from '../src/home/use-home-summary.js';

const SUMMARY = (asOf: Record<string, number>, over: Partial<HomeSummaryResponse> = {}): HomeSummaryResponse => ({
  generatedAt: '2026-10-05T04:30:00.000Z',
  asOf,
  workspaceIds: Object.keys(asOf),
  dueSoonDays: Object.fromEntries(Object.keys(asOf).map((w) => [w, 3])),
  counts: { tickets: 12, open: 9, pastDue: 3, dueSoon: 2, members: 5, notes: 4 },
  ids: { tickets: ['t1'], open: ['t2'], pastDue: ['t3'], dueSoon: ['t4'], members: ['u1'], notes: ['n1'] },
  ...over,
});
const frame = (ws: string, seq: number, type: string) =>
  ({ type: 'event', envelope: { type, workspaceId: ws, workspaceSeq: seq, entity: { kind: 'ticket', id: 'T' }, payload: {} } }) as unknown as ClientStreamFrame;

function fake(answer: () => Promise<HomeSummaryResponse | null> = async () => SUMMARY({ W1: 5 })) {
  const subs = new Map<string, (f: ClientStreamFrame) => void>();
  const getHomeSummary = vi.fn(answer);
  const source = {
    query: { getHomeSummary },
    subscribe: (ws: string, _after: number, cb: (f: ClientStreamFrame) => void) => {
      subs.set(ws, cb);
      return () => { subs.delete(ws); };
    },
  } as unknown as DataSource;
  return { source, subs, getHomeSummary };
}
const SCOPE = { workspaceIds: ['W1'], projectIds: [], mine: true };
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

describe('29.336 useHomeSummary', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); cleanup(); });

  it('29.336 one read per scope key: a rerender with a re-spelled but equal scope does not refetch (control: a new key does)', async () => {
    const { source, getHomeSummary } = fake();
    const { rerender } = renderHook(({ s }) => useHomeSummary(source, s), { initialProps: { s: SCOPE } });
    await flush();
    expect(getHomeSummary).toHaveBeenCalledTimes(1);
    rerender({ s: { workspaceIds: ['W1'], projectIds: [], mine: true } });
    await flush();
    expect(getHomeSummary).toHaveBeenCalledTimes(1);
    rerender({ s: { ...SCOPE, mine: false } });
    await flush();
    expect(getHomeSummary).toHaveBeenCalledTimes(2);
    expect(getHomeSummary).toHaveBeenLastCalledWith(expect.objectContaining({ mine: false }));
  });

  it('29.336 / 29.348 an event above asOf schedules ONE refetch, one at or below it none; an ignored type none (the fake never sends caught-up)', async () => {
    const { source, subs, getHomeSummary } = fake();
    renderHook(() => useHomeSummary(source, SCOPE));
    await flush();
    act(() => { subs.get('W1')?.(frame('W1', 5, 'ticket.transitioned')); subs.get('W1')?.(frame('W1', 2, 'ticket.transitioned')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(getHomeSummary).toHaveBeenCalledTimes(1);
    act(() => { subs.get('W1')?.(frame('W1', 6, 'comment.added')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(getHomeSummary).toHaveBeenCalledTimes(1);
    act(() => { subs.get('W1')?.(frame('W1', 6, 'ticket.transitioned')); subs.get('W1')?.(frame('W1', 7, 'ticket.transitioned')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(getHomeSummary).toHaveBeenCalledTimes(2);
  });

  it('29.348 an event in the SECOND workspace refreshes the summary (control: the first does the same)', async () => {
    const { source, subs, getHomeSummary } = fake(async () => SUMMARY({ W1: 5, W2: 8 }));
    renderHook(() => useHomeSummary(source, { workspaceIds: ['W1', 'W2'], projectIds: [], mine: false }));
    await flush();
    act(() => { subs.get('W2')?.(frame('W2', 9, 'ticket.transitioned')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(getHomeSummary).toHaveBeenCalledTimes(2);
    act(() => { subs.get('W1')?.(frame('W1', 6, 'ticket.transitioned')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(getHomeSummary).toHaveBeenCalledTimes(3);
  });

  it('29.336 an event newer than the first answer that arrived BEFORE it costs one refetch after it', async () => {
    let release!: (v: HomeSummaryResponse) => void;
    const first = new Promise<HomeSummaryResponse>((r) => { release = r; });
    const { source, subs, getHomeSummary } = fake();
    getHomeSummary.mockImplementationOnce(() => first);
    renderHook(() => useHomeSummary(source, SCOPE));
    await flush();
    act(() => { subs.get('W1')?.(frame('W1', 9, 'ticket.transitioned')); }); // no answer yet: remembered, not delivered
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(getHomeSummary).toHaveBeenCalledTimes(1);
    await act(async () => { release(SUMMARY({ W1: 5 })); await vi.advanceTimersByTimeAsync(1_000); });
    expect(getHomeSummary).toHaveBeenCalledTimes(2);
  });

  it('29.336 a rejection keeps the last numbers and sets failed; the next success clears it', async () => {
    const { source, subs, getHomeSummary } = fake();
    const { result } = renderHook(() => useHomeSummary(source, SCOPE));
    await flush();
    expect(result.current.summary?.counts.tickets).toBe(12);
    getHomeSummary.mockImplementationOnce(async () => { throw new Error('boom'); });
    act(() => { subs.get('W1')?.(frame('W1', 6, 'ticket.transitioned')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(result.current.failed).toBe(true);
    expect(result.current.error).toBe('boom');
    expect(result.current.summary?.counts.tickets).toBe(12);
    act(() => { result.current.reload(); });
    await flush();
    expect(result.current.failed).toBe(false);
  });

  it('29.347 a null answer (nothing readable) is the empty state, not a failure', async () => {
    const { source } = fake(async () => null);
    const { result } = renderHook(() => useHomeSummary(source, SCOPE));
    await flush();
    expect(result.current.empty).toBe(true);
    expect(result.current.failed).toBe(false);
    expect(result.current.summary).toBeNull();
  });
});

describe('29.337 / 29.339 the Due label', () => {
  afterEach(() => cleanup());
  const labelFor = (dueSoonDays: number | null) => {
    render(<HomeNumbers home={{ ...toNumbersData(SUMMARY({ W1: 1 })), dueSoonDays }} failed={false} onRetry={() => undefined} pressed={null} onToggle={() => undefined} />);
    return screen.getAllByRole('button')[3]?.textContent;
  };
  it('29.337 Due today for 0, Due in 1 day for 1, Due in N days for N, Due soon when the windows differ', () => {
    expect(labelFor(7)).toContain('Due in 7 days');
    cleanup();
    expect(labelFor(0)).toContain('Due today');
    cleanup();
    expect(labelFor(1)).toContain('Due in 1 day');
    cleanup();
    expect(labelFor(null)).toContain('Due soon');
    expect(dueSoonLabel(null)).toBe('Due soon');
    expect(dueSoonLabel(3)).toBe('Due in 3 days');
  });
  it('29.339 mixed windows (7 and 0) read Due soon, never Due today nor Due in 7 days; both 0 reads Due today; a failed load with a last known N keeps it', () => {
    const mixed = toNumbersData(SUMMARY({ A: 1, B: 1 }, { dueSoonDays: { A: 7, B: 0 } }));
    expect(mixed.dueSoonDays).toBeNull();
    render(<HomeNumbers home={mixed} failed={false} onRetry={() => undefined} pressed={null} onToggle={() => undefined} dueSoonDays={7} />);
    const text = screen.getAllByRole('button')[3]?.textContent ?? '';
    expect(text).toContain('Due soon');
    expect(text).not.toContain('Due today');
    expect(text).not.toContain('7 days');
    cleanup();
    const both = toNumbersData(SUMMARY({ A: 1, B: 1 }, { dueSoonDays: { A: 0, B: 0 } }));
    render(<HomeNumbers home={both} failed={false} onRetry={() => undefined} pressed={null} onToggle={() => undefined} />);
    expect(screen.getAllByRole('button')[3]?.textContent).toContain('Due today');
    cleanup();
    render(<HomeNumbers home={null} failed onRetry={() => undefined} pressed={null} onToggle={() => undefined} dueSoonDays={3} />);
    expect(screen.getAllByRole('button')[3]?.textContent).toContain('Due in 3 days');
  });
});

describe('29.338 Me reaches the read', () => {
  it('29.338 Me asks with mine: true and Everyone with mine: false', () => {
    expect(toScopeArg({ ...defaultScope('W1'), start: 'me' }).mine).toBe(true);
    expect(toScopeArg({ ...defaultScope('W1'), start: 'everyone' }).mine).toBe(false);
  });
});

describe('29.336 FIX 1: a new scope never wears the previous scope\'s numbers', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); cleanup(); });

  it('29.336 a scope change whose read is rejected shows the failure and no old counts; control: a same-key failure keeps the numbers', async () => {
    const { source, subs, getHomeSummary } = fake();
    const { result, rerender } = renderHook(({ s }) => useHomeSummary(source, s), { initialProps: { s: SCOPE } });
    await flush();
    expect(result.current.summary?.counts.tickets).toBe(12);
    // control: the SAME key fails after an answer: the numbers stay
    getHomeSummary.mockImplementationOnce(async () => { throw new Error('same-key'); });
    act(() => { subs.get('W1')?.(frame('W1', 6, 'ticket.transitioned')); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(result.current.failed).toBe(true);
    expect(result.current.summary?.counts.tickets).toBe(12);
    // a NEW key (Me -> Everyone) whose read is rejected: loading first, then the failure, never the previous scope's counts
    getHomeSummary.mockImplementationOnce(async () => { throw new Error('new-key'); });
    rerender({ s: { ...SCOPE, mine: false } });
    expect(result.current.summary).toBeNull();
    await flush();
    expect(result.current.failed).toBe(true);
    expect(result.current.error).toBe('new-key');
    expect(result.current.summary).toBeNull();
  });
});
