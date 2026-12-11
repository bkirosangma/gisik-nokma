import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceRef } from '@gisik-nokma/app-core';
import type { ScopeArg } from '@gisik-nokma/app-core/timeline-graph';
import type { HomeSummaryResponse, TimelineEntry, TimelineIndexResponse } from '@gisik-nokma/domain';
import { Providers, resetLastKnownUser } from '../src/providers.js';
import { eventFrame, frameBus } from './helpers/home-summary.js';
import { stubServices } from './helpers/stub-services.js';

/**
 * 29.335–29.340, 29.347, 29.348 at screen level (WTG Part 4 T7): `HomeScreen` with the REAL `Providers`, a stub `DataSource` whose stream the case
 * pushes frames into, and the roster (`useMyWorkspaces`) held by the case so it can be "still loading". The Knowledge view's canvas is a probe (its own
 * cases are `home-graph.test.tsx`'s); the Timeline is the real one.
 */
const h = vi.hoisted(() => ({ rows: null as unknown, push: vi.fn() }));
vi.mock('../src/use-my-workspaces.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/use-my-workspaces.js')>()),
  useMyWorkspaces: () => ({ rows: h.rows, error: null, reload: () => undefined }),
}));
vi.mock('../src/home/home-graph-canvas.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/home/home-graph-canvas.js')>()),
  HomeGraphCanvas: () => <div data-testid="kg-probe" />,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, replace: vi.fn() }),
  useParams: () => ({}),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../src/auth-client.js', () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: 'u_kiro', name: 'Kiro', email: 'kiro@example.com' } }, isPending: false }),
    signOut: async () => ({ data: {}, error: null }),
  },
}));

import { HomeScreen } from '../src/home/home-screen.js';
import { LAST_WORKSPACE_KEY, clearLastWorkspaceCache } from '../src/use-last-workspace.js';
import { clearWorkspaceNameCache } from '../src/use-workspace-name.js';

const SCOPE_KEY = 'gn.home.scope.v1';
const TODAY = '2026-10-03';
const ws = (id: string, name: string, projects: Array<{ id: string; name: string }>): WorkspaceRef =>
  ({ id, name, prefix: id, role: 'owner', archived: false, memberCount: 2, nameRestrictedProjectCount: 0, projects: projects.map((p) => ({ archived: false, ...p })) }) as unknown as WorkspaceRef;
const A = ws('ws_a', 'Alpha', [{ id: 'pa1', name: 'Harvest' }]);
const B = ws('ws_b', 'Beta', [{ id: 'pb1', name: 'Brand' }]);
const NOTIFICATIONS = { notifications: { unreadCount: async () => 0 } };

const entry = (id: string, workspaceId: string, lane: string, start: string, end: string): TimelineEntry => ({
  id, workspaceId, key: `K-${id}`, draft: false, kind: 'ticket', lane, pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId: null,
  segments: [{ start, end, pass: 1, type: 'planned' }],
});
const summary = (asOf: Record<string, number>, over: Partial<HomeSummaryResponse> = {}): HomeSummaryResponse => ({
  generatedAt: '2026-10-03T04:30:00.000Z', asOf, workspaceIds: Object.keys(asOf), dueSoonDays: Object.fromEntries(Object.keys(asOf).map((w) => [w, 3])),
  counts: { tickets: 4, open: 3, pastDue: 2, dueSoon: 1, members: 2, notes: 1 },
  ids: { tickets: ['ta', 'tb'], open: ['ta'], pastDue: ['ta', 'tb'], dueSoon: ['tb'], members: ['u1'], notes: ['n1'] }, ...over,
});
const index = (asOf: Record<string, number>, items: TimelineEntry[]): TimelineIndexResponse => ({ today: TODAY, asOf, items, flows: [], tray: { count: 0 }, truncated: null });
const BOTH = [entry('ta', 'ws_a', 'pa1', '2026-10-01', '2026-10-02'), entry('tb', 'ws_b', 'pb1', '2026-10-03', '2026-10-04')];

function setup(opts: { summaryAnswer?: () => Promise<HomeSummaryResponse | null>; indexAnswer?: () => Promise<TimelineIndexResponse | null>; rows?: WorkspaceRef[] | null } = {}) {
  h.rows = opts.rows === undefined ? [A, B] : opts.rows;
  const bus = frameBus();
  const getHomeSummary = vi.fn<(scope: ScopeArg) => Promise<HomeSummaryResponse | null>>(opts.summaryAnswer ?? (async () => summary({ ws_a: 5, ws_b: 5 })));
  const getTimelineIndex = vi.fn(opts.indexAnswer ?? (async () => index({ ws_a: 5, ws_b: 5 }, BOTH)));
  const getTimelineChunk = vi.fn(async () => ({ items: [], nextCursor: null }));
  const services = stubServices(
    { getMyWorkspaces: async () => [A, B], getHomeSummary, getTimelineIndex, getTimelineChunk, getTimelineTray: async () => null },
    NOTIFICATIONS,
  );
  services.dataSource.subscribe = bus.subscribe;
  const tree = () => (
    <Providers services={services}>
      <HomeScreen />
    </Providers>
  );
  const view = render(tree());
  return { ...view, bus, getHomeSummary, getTimelineIndex, getTimelineChunk, tree };
}
const store = (scope: object): void => window.localStorage.setItem(SCOPE_KEY, JSON.stringify(scope));
const TWO = { workspaceIds: ['ws_a', 'ws_b'], projectIds: [], start: 'everyone', view: 'knowledge' };
const scopeWrites = (spy: ReturnType<typeof vi.spyOn>): number => spy.mock.calls.filter(([k]) => k === SCOPE_KEY).length;
const tile = (name: string) => screen.getByRole('button', { name });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(LAST_WORKSPACE_KEY, JSON.stringify({ userId: 'u_kiro', workspaceId: 'ws_a' }));
  clearLastWorkspaceCache();
  clearWorkspaceNameCache();
  resetLastKnownUser();
  h.push.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('29.335 the stored scope waits for the roster, and only the person writes it', () => {
  it('29.335 with the roster loading the default scope is used and storage is never written; when the roster arrives the stored two-workspace scope is what the bar and the next request use; control: the person\'s own change writes once', async () => {
    store(TWO);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const view = setup({ rows: null });
    await waitFor(() => expect(view.getHomeSummary).toHaveBeenCalled());
    expect(view.getHomeSummary.mock.calls[0]?.[0]).toMatchObject({ workspaceIds: ['ws_a'], mine: true });
    expect(scopeWrites(setItem)).toBe(0);
    expect(window.localStorage.getItem(SCOPE_KEY)).toBe(JSON.stringify(TWO)); // the stored scope survived the wait

    h.rows = [A, B];
    view.rerender(view.tree());
    await waitFor(() => expect(view.getHomeSummary.mock.calls.some(([s]) => s.workspaceIds.length === 2)).toBe(true));
    expect(view.getHomeSummary.mock.calls[view.getHomeSummary.mock.calls.length - 1]?.[0]).toMatchObject({ workspaceIds: ['ws_a', 'ws_b'], mine: false });
    expect(within(screen.getByRole('group', { name: 'Home scope' })).getByRole('button', { name: /Workspaces/ }).textContent).toContain('All');
    expect(scopeWrites(setItem)).toBe(0);

    await userEvent.click(screen.getByRole('radio', { name: 'Me' }));
    expect(scopeWrites(setItem)).toBe(1);
    expect(JSON.parse(window.localStorage.getItem(SCOPE_KEY) ?? '{}')).toMatchObject({ start: 'me', workspaceIds: ['ws_a', 'ws_b'] });
  });
});

describe('29.340 Escape closes an open multi-select before it clears the highlight', () => {
  it('29.340 the first Escape closes the Projects panel and the number stays lit, the second clears it; control: Escape with no panel open clears it', async () => {
    store({ ...TWO, workspaceIds: ['ws_a'] });
    setup();
    const pastDue = await screen.findByRole('button', { name: '2 Past due' });
    await userEvent.click(pastDue);
    expect(pastDue).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: /Projects/ }));
    expect(screen.getByRole('group', { name: 'Projects' })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Projects' })).toBeNull());
    expect(pastDue).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(pastDue).toHaveAttribute('aria-pressed', 'false'));
    // control: nothing open, an Escape clears a lit number
    await userEvent.click(pastDue);
    expect(pastDue).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(pastDue, { key: 'Escape' });
    await waitFor(() => expect(pastDue).toHaveAttribute('aria-pressed', 'false'));
  });
});

describe('29.336 the numbers read once per scope; panning never asks again', () => {
  it('29.336 on the Timeline a window load leaves getHomeSummary at its call count; control: switching Start from adds exactly one', async () => {
    store({ ...TWO, view: 'timeline' });
    const view = setup();
    await waitFor(() => expect(document.querySelector('.gn-tlg-bar')).not.toBeNull(), { timeout: 5_000 });
    await flush();
    const before = view.getHomeSummary.mock.calls.length;
    expect(before).toBe(1);
    // the graph's own window callback loads chunks (the index covers the scope; the chunk adds titles)
    await waitFor(() => expect(view.getTimelineChunk).toHaveBeenCalled());
    await flush();
    expect(view.getHomeSummary.mock.calls.length).toBe(before);
    await userEvent.click(screen.getByRole('radio', { name: 'Me' }));
    await waitFor(() => expect(view.getHomeSummary.mock.calls.length).toBe(before + 1));
    expect(view.getHomeSummary.mock.calls[before]?.[0]).toMatchObject({ mine: true });
  });
});

describe('29.347 a workspace that stops being readable while Home is open', () => {
  it('29.347 the next refresh drops it from the numbers and the lanes with no alert; when nothing readable is left the empty state shows', async () => {
    store({ ...TWO, view: 'timeline' });
    const answers: Array<{ s: HomeSummaryResponse | null; i: TimelineIndexResponse | null }> = [
      { s: summary({ ws_a: 5, ws_b: 5 }), i: index({ ws_a: 5, ws_b: 5 }, BOTH) },
      { s: summary({ ws_a: 6 }, { counts: { tickets: 1, open: 1, pastDue: 1, dueSoon: 0, members: 1, notes: 0 }, ids: { tickets: ['ta'], open: ['ta'], pastDue: ['ta'], dueSoon: [], members: ['u1'], notes: [] } }), i: index({ ws_a: 6 }, [BOTH[0] as TimelineEntry]) },
      { s: null, i: null },
    ];
    let si = 0;
    let ii = 0;
    const view = setup({
      summaryAnswer: async () => (answers[Math.min(si++, 2)] as (typeof answers)[number]).s,
      indexAnswer: async () => (answers[Math.min(ii++, 2)] as (typeof answers)[number]).i,
    });
    await waitFor(() => expect(document.querySelectorAll('.gn-tlg-heading').length).toBe(2), { timeout: 5_000 });
    expect(await screen.findByRole('button', { name: '4 Tickets' })).toBeTruthy();
    act(() => view.bus.push('ws_a', { type: 'refresh' } as never));
    await waitFor(() => expect(screen.getByRole('button', { name: '1 Tickets' })).toBeTruthy(), { timeout: 3_000 });
    await waitFor(() => expect([...document.querySelectorAll('.gn-tlg-heading')].map((e) => e.textContent)).toEqual(['Alpha / Harvest']));
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => view.bus.push('ws_a', { type: 'refresh' } as never));
    expect(await screen.findByText('Nothing scheduled in these projects', {}, { timeout: 3_000 })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    // the stored scope keeps working next load: readScope drops an id the roster no longer holds
    expect(h.rows).toEqual([A, B]);
  });
});

describe('29.348 a live event in the SECOND workspace', () => {
  it('29.348 with A and B picked a ticket.transitioned in B above its asOf refreshes the summary within 400 ms plus the read and the lit set follows; control: the same event in A does the same', async () => {
    store({ ...TWO, view: 'timeline' });
    let pastDueIds = ['ta'];
    const view = setup({
      summaryAnswer: async () => summary({ ws_a: 5, ws_b: 5 }, { ids: { tickets: ['ta', 'tb'], open: ['ta'], pastDue: pastDueIds, dueSoon: [], members: ['u1'], notes: [] }, counts: { tickets: 4, open: 3, pastDue: pastDueIds.length, dueSoon: 0, members: 2, notes: 0 } }),
    });
    await waitFor(() => expect(document.querySelector('.gn-tlg-bar')).not.toBeNull(), { timeout: 5_000 });
    await userEvent.click(await screen.findByRole('button', { name: '1 Past due' }));
    const note = () => document.querySelector('.gn-home__note-text')?.textContent;
    await waitFor(() => expect(note()).toBe('1 past due, lit up on the timeline.'));
    const calls = view.getHomeSummary.mock.calls.length;
    pastDueIds = ['ta', 'tb'];
    act(() => view.bus.push('ws_b', eventFrame('ws_b', 6, 'ticket.transitioned', 'tb')));
    await waitFor(() => expect(view.getHomeSummary.mock.calls.length).toBe(calls + 1), { timeout: 3_000 });
    await waitFor(() => expect(note()).toBe('2 past due, lit up on the timeline.'));
    // control: the first workspace
    pastDueIds = ['tb'];
    act(() => view.bus.push('ws_a', eventFrame('ws_a', 6, 'ticket.transitioned', 'ta')));
    await waitFor(() => expect(view.getHomeSummary.mock.calls.length).toBe(calls + 2), { timeout: 3_000 });
    await waitFor(() => expect(note()).toBe('1 past due, lit up on the timeline.'));
  });
});
