// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientStreamFrame, DataSource } from '../../src/data-source.js';
import { clearLiveQueryCache } from '../../src/views/live-query-cache.js';
import { TicketTimeline } from '../../src/timeline-graph/ticket-timeline.js';
import { fedge, fflow, fnode } from './helpers/flow.js';

const TODAY = '2026-10-03';
afterEach(cleanup);
beforeEach(() => {
  clearLiveQueryCache();
  window.localStorage.removeItem('gn.timeline.plannedVsActual');
});

/** A stream source that is workspace-aware, like the real one, with the three range reads as spies (the proof there is NO range route). */
function fixture(estimate = { current: 2 }) {
  const byWorkspace = new Map<string, Set<(item: ClientStreamFrame) => void>>();
  const getFlow = vi.fn(async () => {
    const a = fnode('A', { planned: [{ pass: 1, start: '2026-10-05', end: estimate.current === 2 ? '2026-10-06' : '2026-10-09', basis: 'explicit', pruned: false }], estimate: estimate.current });
    const b = fnode('B', { planned: [{ pass: 1, start: estimate.current === 2 ? '2026-10-07' : '2026-10-10', end: '2026-10-12', basis: 'chained', pruned: false }] });
    const u = fnode('U', { planned: [], tray: 'no-dates' });
    return fflow([a, b, u], [fedge('A', 'B')]);
  });
  const getTimelineIndex = vi.fn();
  const getTimelineChunk = vi.fn();
  const getTimelineTray = vi.fn();
  const source = {
    query: { getFlow, getMembers: vi.fn(async () => [{ id: 'u1', name: 'Ama Rangsa', email: 'ama@x.test' }]), getTimelineIndex, getTimelineChunk, getTimelineTray },
    subscribe: (ws: string, _after: number, next: (item: ClientStreamFrame) => void) => {
      const set = byWorkspace.get(ws) ?? new Set();
      set.add(next);
      byWorkspace.set(ws, set);
      return () => set.delete(next);
    },
  } as unknown as DataSource;
  return { source, getFlow, ranges: [getTimelineIndex, getTimelineChunk, getTimelineTray], fire: (ws: string) => byWorkspace.get(ws)?.forEach((cb) => cb({ type: 'event', workspaceId: ws, envelope: {} as never } as ClientStreamFrame)) };
}
const mount = (source: DataSource, over: Partial<Parameters<typeof TicketTimeline>[0]> = {}) =>
  render(<TicketTimeline source={source} workspaceId="W" ticketId="A" today={TODAY} orientation="landscape" selected={null} onSelect={() => undefined} onOpenField={() => undefined} {...over} />);
const left = (id: string): number => Number.parseFloat((document.querySelector(`[data-draw-id^="${id}:"]`) as HTMLElement).style.left);

describe('29.313 the sheet reads the flow whole and asks no range route', () => {
  it('29.313 ONE getFlow, the flow drawn with its bars, edge and tray; /v1/timeline/* never called', async () => {
    const f = fixture();
    mount(f.source);
    await waitFor(() => expect(document.querySelector('[data-draw-id^="A:"]')).not.toBeNull());
    expect(f.getFlow).toHaveBeenCalledTimes(1);
    for (const r of f.ranges) expect(r).not.toHaveBeenCalled();
    expect(document.querySelectorAll('.gn-tlg-bar')).toHaveLength(2);
    expect(screen.getByText('1 link')).toBeTruthy();
    expect(screen.getByText('Title U')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add dates' })).toBeTruthy();
  });
  it('29.313 a failed read shows the error with Retry, not a loading sentence', async () => {
    const f = fixture();
    f.getFlow.mockRejectedValueOnce(new Error('boom'));
    mount(f.source);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load the timeline."));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(document.querySelector('[data-draw-id^="A:"]')).not.toBeNull());
  });
});

describe('29.326 live in the sheet', () => {
  it('29.326 an event in this workspace re-reads after the debounce: B moves by the longer estimate, the switch and the selection survive; control: another workspace changes nothing', async () => {
    const est = { current: 2 };
    const f = fixture(est);
    const { rerender } = mount(f.source, { selected: 'B' });
    await waitFor(() => expect(document.querySelector('[data-draw-id^="B:"]')).not.toBeNull());
    fireEvent.click(screen.getByRole('switch', { name: 'Planned vs actual' }));
    const before = left('B');
    f.fire('OTHER');
    await new Promise((r) => setTimeout(r, 350));
    expect(f.getFlow).toHaveBeenCalledTimes(1); // control: an event in another workspace never reaches this subscription
    est.current = 5;
    act(() => f.fire('W'));
    await waitFor(() => expect(f.getFlow).toHaveBeenCalledTimes(2), { timeout: 2_000 });
    await waitFor(() => expect(left('B') - before).toBe(3 * 24));
    rerender(<TicketTimeline source={f.source} workspaceId="W" ticketId="A" today={TODAY} orientation="landscape" selected="B" onSelect={() => undefined} onOpenField={() => undefined} />);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    expect((document.querySelector('[data-draw-id^="B:"]') as HTMLElement).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('29.333 the revised mark names the member from the roster', () => {
  const decision = (by: string) => fnode('D', {
    kind: 'decision', planned: [], periods: [{ start: '2026-10-01', end: '2026-10-01', pass: 1 }],
    passes: [{ pass: 1, outcome: 'No', by: 'u1', at: '2026-10-01T04:00:00.000Z', revisions: [{ from: 'Yes', to: 'No', by, at: '2026-10-02T12:34:00.000Z' }] }],
  });
  const withDecision = (by: string): DataSource => {
    const f = fixture();
    (f.source.query as unknown as { getFlow: unknown }).getFlow = vi.fn(async () => fflow([decision(by)], []));
    return f.source;
  };
  it('29.333 a reviser in the roster is named; control: one outside the roster leaves "by ..." out', async () => {
    mount(withDecision('u1'), { ticketId: 'D' });
    await waitFor(() => expect(document.querySelector('.gn-tlg-revised')?.getAttribute('title')).toBe('Decision revised: Yes → No by Ama Rangsa, 2 Oct 18:04'));
    cleanup();
    clearLiveQueryCache();
    mount(withDecision('ghost'), { ticketId: 'D' });
    await waitFor(() => expect(document.querySelector('.gn-tlg-revised')?.getAttribute('title')).toBe('Decision revised: Yes → No, 2 Oct 18:04'));
  });
});
