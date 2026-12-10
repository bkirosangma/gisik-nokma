// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIstToday } from '../src/use-ist-today';

describe('29.311 useIstToday', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-03T18:29:59Z')); // 23:59:59 IST
  });
  afterEach(() => vi.useRealTimers());

  it('29.311 reads the IST day, keeps it until IST midnight, then moves; one timer, cleared on unmount', () => {
    const { result, rerender, unmount } = renderHook(() => useIstToday());
    expect(result.current).toBe('2026-10-03');
    expect(vi.getTimerCount()).toBe(1); // control: the count sees the hook's timer
    act(() => { vi.advanceTimersByTime(500); });
    rerender();
    expect(result.current).toBe('2026-10-03'); // 500 ms later: still before midnight
    act(() => { vi.advanceTimersByTime(1_500); });
    expect(result.current).toBe('2026-10-04');
    expect(vi.getTimerCount()).toBe(1); // re-armed for the next midnight, not left running twice
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
