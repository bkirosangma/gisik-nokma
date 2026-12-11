import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientStreamFrame, DataSource, WorkspaceRef } from '@gisik-nokma/app-core';
import type { HomeSummaryResponse, TimelineEntry, TimelineFlow, TimelineFlowNode, TimelineIndexResponse } from '@gisik-nokma/domain';
import { ruleExactly, valueOf } from '../../../packages/ui/test/helpers/css-rules.js';

const h = vi.hoisted(() => ({ props: [] as Array<Record<string, unknown>> }));
vi.mock('@gisik-nokma/app-core/timeline-graph', async (importOriginal) => {
  const real = await importOriginal<typeof import('@gisik-nokma/app-core/timeline-graph')>();
  const { createElement } = await import('react');
  // The REAL graph, wrapped so each case can read the props Home handed it (the glide target, the window callbacks).
  return { ...real, TimelineGraph: (p: Record<string, unknown>) => { h.props.push(p); return createElement(real.TimelineGraph as never, p as never); } };
});

import { HomeTimeline, type HomeTimelineProps } from '../src/home/home-timeline.js';
import { timelineNote } from '../src/home/home-timeline-note.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const UI_CSS = readFileSync(resolve(HERE, '../../../packages/ui/src/ui.css'), 'utf8');
const TODAY = '2026-10-03';

const node = (id: string): TimelineFlowNode => ({
  id, typeId: 'task', stateId: 'todo', category: 'open', closed: false, trashed: false, draft: false, parentId: null, isDecision: false, outcome: null, passes: [],
  notTaken: null, waitForAll: false, started: false, rounds: 1, periods: [], explicitStart: null, explicitDue: null, estimate: 2, reworkEstimate: null,
  initialStateId: 'todo', firstTerminalStateId: 'done',
});
const entry = (id: string, lane: string, flowId: string | null, start: string, end: string, workspaceId = 'W1'): TimelineEntry => ({
  id, workspaceId, key: `GN-${id}`, draft: false, kind: 'ticket', lane, pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId,
  segments: [{ start, end, pass: 1, type: 'planned' }],
});
/** P1: flow F1 A -> B -> C, a singleton S and a collaborator-only X. P2: flow F2 D -> E. One undated ticket in the tray. */
const ITEMS = [
  entry('A', 'P1', 'F1', '2026-10-01', '2026-10-02'), entry('B', 'P1', 'F1', '2026-10-03', '2026-10-04'), entry('C', 'P1', 'F1', '2026-10-05', '2026-10-06'),
  entry('D', 'P2', 'F2', '2026-10-02', '2026-10-03'), entry('E', 'P2', 'F2', '2026-10-04', '2026-10-05'),
  entry('S', 'P1', null, '2026-10-06', '2026-10-07'), entry('X', 'P1', null, '2026-10-07', '2026-10-08'),
];
const FLOWS: TimelineFlow[] = [
  { id: 'F1', workspaceId: 'W1', truncated: false, nodes: [node('A'), node('B'), node('C')], edges: [{ from: 'A', to: 'B', kind: 'leads_to', label: null }, { from: 'B', to: 'C', kind: 'leads_to', label: null }] },
  { id: 'F2', workspaceId: 'W1', truncated: false, nodes: [node('D'), node('E')], edges: [{ from: 'D', to: 'E', kind: 'leads_to', label: null }] },
];
const INDEX = (over: Partial<TimelineIndexResponse> = {}): TimelineIndexResponse => ({
  today: TODAY, asOf: { W1: 5 }, items: ITEMS, flows: FLOWS, tray: { count: 1 }, truncated: null, ...over,
});
const SUMMARY = (ids: Partial<HomeSummaryResponse['ids']> = {}, counts: Partial<HomeSummaryResponse['counts']> = {}): HomeSummaryResponse => ({
  generatedAt: '2026-10-03T04:30:00.000Z', asOf: { W1: 5 }, workspaceIds: ['W1'], dueSoonDays: { W1: 3 },
  counts: { tickets: 8, open: 7, pastDue: 3, dueSoon: 2, members: 4, notes: 1, ...counts },
  ids: { tickets: ['A', 'B', 'C', 'D', 'E', 'S', 'X', 'U'], open: ['A'], pastDue: ['B', 'C', 'GONE'], dueSoon: ['U'], members: ['u1'], notes: ['n1'], ...ids },
});
const ws = (id: string, name: string, projects: Array<{ id: string; name: string }>): WorkspaceRef =>
  ({ id, name, prefix: id, role: 'owner', archived: false, memberCount: 2, nameRestrictedProjectCount: 0, projects: projects.map((p) => ({ archived: false, ...p })) }) as unknown as WorkspaceRef;
const WORKSPACES = [ws('W1', 'Kalita Tea', [{ id: 'P1', name: 'Harvest' }, { id: 'P2', name: 'Packing' }, { id: 'P3', name: 'Unused' }]), ws('W2', 'Studio', [{ id: 'P9', name: 'Brand' }])];

type Fake = ReturnType<typeof fake>;
function fake(index: () => Promise<TimelineIndexResponse | null> = async () => INDEX()) {
  const subs = new Map<string, (f: ClientStreamFrame) => void>();
  const getTimelineIndex = vi.fn(index);
  const getTimelineChunk = vi.fn(async () => ({ items: [], nextCursor: null }));
  const source = {
    query: { getTimelineIndex, getTimelineChunk, getTimelineTray: vi.fn(async () => null) },
    subscribe: (ws: string, _a: number, cb: (f: ClientStreamFrame) => void) => { subs.set(ws, cb); return () => { subs.delete(ws); }; },
  } as unknown as DataSource;
  return { source, subs, getTimelineIndex, getTimelineChunk };
}
function props(f: Fake, over: Partial<HomeTimelineProps> = {}): HomeTimelineProps {
  return {
    source: f.source, scope: { workspaceIds: ['W1'], projectIds: [], mine: false }, summary: SUMMARY(), pressed: null, dueSoonDays: 3, workspaces: WORKSPACES,
    today: TODAY, orientation: 'landscape', onOpenTicket: vi.fn(), onNote: vi.fn(), ...over,
  };
}
const lastGraph = (): Record<string, unknown> => h.props[h.props.length - 1] as Record<string, unknown>;
const ready = async () => { await waitFor(() => expect(document.querySelector('.gn-tlg-bar')).not.toBeNull()); };
const bar = (id: string): HTMLElement => document.querySelector(`[data-draw-id^="${id}:"]`) as HTMLElement;
const dimmed = (): string[] => [...document.querySelectorAll('.gn-tlg-bar[data-dim="true"]')].map((e) => (e.getAttribute('data-draw-id') ?? '').split(':')[0] ?? '').sort();
const edgeCount = (): number => document.querySelectorAll('.gn-tlg-edges g[data-draw-id]').length;

beforeEach(() => { h.props.length = 0; });
afterEach(() => cleanup());

describe('29.340 a number lights its tickets on the timeline', () => {
  it('29.340 pressing Past due dims every other bar (data-dim-kind lit) and unpressing clears; control: nothing pressed, nothing dims; the stylesheet gives lit 25% / edges 12%, flow 32%', async () => {
    const f = fake();
    const p = props(f);
    const { rerender } = render(<HomeTimeline {...p} />);
    await ready();
    expect(dimmed()).toEqual([]);
    expect(document.querySelectorAll('[data-dim="true"]').length).toBe(0);
    rerender(<HomeTimeline {...p} pressed="pastDue" />);
    await waitFor(() => expect(dimmed()).toEqual(['A', 'D', 'E', 'S', 'X']));
    expect(document.querySelector('.gn-tlg-canvas')?.getAttribute('data-dim-kind')).toBe('lit');
    expect(bar('B').getAttribute('data-dim')).toBe('false');
    rerender(<HomeTimeline {...p} pressed={null} />);
    await waitFor(() => expect(dimmed()).toEqual([]));
    expect(valueOf(ruleExactly(UI_CSS, ".gn-tlg-canvas[data-dim-kind='lit'] [data-dim='true']"), 'opacity')).toBe('0.25');
    expect(valueOf(ruleExactly(UI_CSS, ".gn-tlg-canvas[data-dim-kind='lit'] .gn-tlg-edges [data-dim='true']"), 'opacity')).toBe('0.12');
    expect(valueOf(ruleExactly(UI_CSS, ".gn-tlg-canvas[data-dim-kind='flow'] [data-dim='true']"), 'opacity')).toBe('0.32');
  });
});

describe('29.341 the glide, and the empty lit set', () => {
  it('29.341 pressing glides to the EARLIEST start of the drawn lit tickets; a reload that re-renders does not glide again; control: one drawn lit ticket glides to its start', async () => {
    const f = fake();
    const p = props(f);
    const { rerender } = render(<HomeTimeline {...p} />);
    await ready();
    expect(lastGraph().glideTo ?? null).toBeNull();
    rerender(<HomeTimeline {...p} pressed="pastDue" />);
    await waitFor(() => expect(lastGraph().glideTo).toMatchObject({ day: '2026-10-03' })); // B (10-03) before C (10-05)
    const nonce = (lastGraph().glideTo as { nonce: number }).nonce;
    rerender(<HomeTimeline {...p} pressed="pastDue" summary={SUMMARY()} />); // a new answer object: a reload
    expect((lastGraph().glideTo as { nonce: number }).nonce).toBe(nonce);
    rerender(<HomeTimeline {...p} pressed="open" summary={SUMMARY({ open: ['E'] })} />);
    await waitFor(() => expect(lastGraph().glideTo).toMatchObject({ day: '2026-10-04' }));
  });

  it('29.341 none drawn (undated, or out of the index): the surface does not move, the note says so, and clearing still works; Members and Notes light nothing and say so', async () => {
    const f = fake();
    const onNote = vi.fn();
    const p = props(f, { onNote });
    const { rerender } = render(<HomeTimeline {...p} />);
    await ready();
    rerender(<HomeTimeline {...p} pressed="dueSoon" />); // ids: ['U'], the undated ticket in the tray
    await waitFor(() => expect(onNote).toHaveBeenLastCalledWith('None are drawn on the timeline.'));
    expect(lastGraph().glideTo ?? null).toBeNull();
    expect(dimmed()).toEqual(['A', 'B', 'C', 'D', 'E', 'S', 'X']); // everything is dimmed: the lit set is empty
    rerender(<HomeTimeline {...p} pressed={null} />);
    await waitFor(() => expect(onNote).toHaveBeenLastCalledWith(''));
    expect(dimmed()).toEqual([]);
    rerender(<HomeTimeline {...p} pressed="members" />);
    await waitFor(() => expect(onNote).toHaveBeenLastCalledWith('Members are not drawn on the timeline.'));
    expect(dimmed()).toEqual([]);
    expect(lastGraph().glideTo ?? null).toBeNull();
  });
});

describe('29.342 the note counts what is not drawn', () => {
  it('29.342 "3 tickets, lit up on the timeline. 12 not drawn." counts the number minus the lit ids with a bar; an id out of the index is not drawn; nothing missing has no second clause', () => {
    expect(timelineNote({ key: 'tickets', total: 15, lit: 3, dueSoonDays: 3 })).toBe('3 tickets, lit up on the timeline. 12 not drawn.');
    expect(timelineNote({ key: 'tickets', total: 3, lit: 3, dueSoonDays: 3 })).toBe('3 tickets, lit up on the timeline.');
    expect(timelineNote({ key: 'pastDue', total: 3, lit: 0, dueSoonDays: 3 })).toBe('None are drawn on the timeline.');
    expect(timelineNote({ key: 'dueSoon', total: 2, lit: 2, dueSoonDays: 3 })).toBe('2 due in 3 days, lit up on the timeline.');
    expect(timelineNote({ key: 'dueSoon', total: 2, lit: 1, dueSoonDays: null })).toBe('1 due soon, lit up on the timeline. 1 not drawn.');
    expect(timelineNote({ key: 'pastDue', total: 0, lit: 0, dueSoonDays: 3 })).toBe('');
  });
  it('29.342 through the screen: pastDue counts 3 with ids B, C and GONE (not in the index): "2 past due, lit up on the timeline. 1 not drawn."', async () => {
    const f = fake();
    const onNote = vi.fn();
    const p = props(f, { onNote });
    const { rerender } = render(<HomeTimeline {...p} />);
    await ready();
    rerender(<HomeTimeline {...p} pressed="pastDue" />);
    await waitFor(() => expect(onNote).toHaveBeenLastCalledWith('2 past due, lit up on the timeline. 1 not drawn.'));
  });
});

describe('29.343 lanes', () => {
  it('29.343 one lane per project that has work, prefixed by the workspace name when several workspaces are picked; an unused project gets no lane', async () => {
    const one = fake();
    render(<HomeTimeline {...props(one)} />);
    await ready();
    expect([...document.querySelectorAll('.gn-tlg-heading')].map((e) => e.textContent)).toEqual(['Harvest', 'Packing']);
    cleanup();
    const two = fake();
    render(<HomeTimeline {...props(two, { scope: { workspaceIds: ['W1', 'W2'], projectIds: [], mine: false } })} />);
    await ready();
    expect([...document.querySelectorAll('.gn-tlg-heading')].map((e) => e.textContent)).toEqual(['Kalita Tea / Harvest', 'Kalita Tea / Packing']);
  });
});

describe('29.344 arrows for the selected flow only', () => {
  it('29.344 nothing selected: no arrow; A selected: its flow\'s 2 (not 3); D swaps to 1; a singleton none; the same bar again clears; the dim is the flow kind', async () => {
    const f = fake();
    render(<HomeTimeline {...props(f)} />);
    await ready();
    expect(edgeCount()).toBe(0);
    fireEvent.click(bar('A'));
    await waitFor(() => expect(edgeCount()).toBe(2));
    expect(document.querySelector('.gn-tlg-canvas')?.getAttribute('data-dim-kind')).toBe('flow');
    expect(dimmed()).toEqual(['D', 'E', 'S', 'X']);
    fireEvent.click(bar('D'));
    await waitFor(() => expect(edgeCount()).toBe(1));
    fireEvent.click(bar('S'));
    await waitFor(() => expect(edgeCount()).toBe(0)); // control: a singleton has no flow
    fireEvent.click(bar('A'));
    await waitFor(() => expect(edgeCount()).toBe(2));
    fireEvent.click(bar('A'));
    await waitFor(() => expect(edgeCount()).toBe(0));
  });

  it('29.344 no arrow crosses workspaces: a flow\'s edge to a ticket of another workspace is never drawn', async () => {
    const cross: TimelineFlow = { id: 'F1', workspaceId: 'W1', truncated: false, nodes: [node('A'), node('B')], edges: [{ from: 'A', to: 'B', kind: 'leads_to', label: null }] };
    const f = fake(async () => INDEX({ items: [entry('A', 'P1', 'F1', '2026-10-01', '2026-10-02'), entry('B', 'P9', 'F9', '2026-10-03', '2026-10-04', 'W2')], flows: [cross] }));
    render(<HomeTimeline {...props(f, { scope: { workspaceIds: ['W1', 'W2'], projectIds: [], mine: false } })} />);
    await ready();
    fireEvent.click(bar('A'));
    await waitFor(() => expect(bar('A').getAttribute('aria-pressed')).toBe('true'));
    expect(edgeCount()).toBe(0);
  });
});

describe('29.346 states', () => {
  it('29.346 loading is a skeleton region of lane headings and ghost bars', () => {
    const f = fake(() => new Promise<TimelineIndexResponse | null>(() => undefined));
    render(<HomeTimeline {...props(f)} />);
    const region = screen.getByRole('status', { name: /Loading the timeline/ }, ) ;
    expect(region).toBeTruthy();
    expect(document.querySelectorAll('.gn-home__tl-skel-lane').length).toBe(3);
  });

  it('29.346 empty reads the sentence (control: with undated tickets it says how many, and the graph stays for its tray)', async () => {
    const none = fake(async () => null);
    render(<HomeTimeline {...props(none)} />);
    expect((await screen.findByRole('status')).textContent).toBe('Nothing scheduled in these projects');
    cleanup();
    const tray = fake(async () => INDEX({ items: [], flows: [], tray: { count: 2 } }));
    render(<HomeTimeline {...props(tray)} />);
    await waitFor(() => expect(screen.getByText('Nothing scheduled in these projects (2 not on the timeline yet)')).toBeTruthy());
    expect(document.querySelector('.gn-tlg')).not.toBeNull();
  });

  it('29.346 an error reads Couldn\'t load the timeline. with Retry, keeps what is drawn, and Retry reads again', async () => {
    const f = fake();
    render(<HomeTimeline {...props(f)} />);
    await ready();
    expect(screen.queryByRole('alert')).toBeNull();
    f.getTimelineIndex.mockImplementationOnce(async () => { throw new Error('down'); });
    act(() => f.subs.get('W1')?.({ type: 'refresh' } as unknown as ClientStreamFrame));
    const alert = await screen.findByRole('alert', {}, { timeout: 3_000 });
    expect(alert.textContent).toContain("Couldn't load the timeline.");
    expect(document.querySelector('.gn-tlg-bar')).not.toBeNull(); // what was drawn stays
    const calls = f.getTimelineIndex.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(f.getTimelineIndex.mock.calls.length).toBe(calls + 1));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('29.346 a cut index shows "Older work isn\'t drawn: 4 items before 3 Mar"', async () => {
    const f = fake(async () => INDEX({ truncated: { dropped: 4, before: '2026-03-03' } }));
    render(<HomeTimeline {...props(f)} />);
    await waitFor(() => expect(screen.getByText("Older work isn't drawn: 4 items before 3 Mar")).toBeTruthy());
  });

  it('29.346 with no bar in view a pill offers the next and previous bar, which glide; no control is named Earlier / Later / Previous / Next', async () => {
    const f = fake(async () => INDEX({ items: [...ITEMS, entry('Z', 'P1', null, '2026-12-20', '2026-12-21')] }));
    render(<HomeTimeline {...props(f)} />);
    await ready();
    expect(screen.queryByText('Nothing in view')).toBeNull();
    const names = () => screen.queryAllByRole('button').map((b) => (b.textContent ?? '').trim()).filter((n) => /^(Earlier|Later|Previous|Next)$/i.test(n));
    expect(names()).toEqual([]);
    act(() => (lastGraph().onVisibleDays as (a: string, b: string) => void)('2026-11-01', '2026-11-10'));
    await screen.findByText('Nothing in view');
    expect(screen.getByRole('button', { name: 'Jump to the next bar' })).toBeTruthy(); // control: the same scan finds the named jumps, so it could see an Earlier
    expect(names()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Jump to the next bar' }));
    expect(lastGraph().glideTo).toMatchObject({ day: '2026-12-20' });
    fireEvent.click(screen.getByRole('button', { name: 'Jump to the previous bar' }));
    expect(lastGraph().glideTo).toMatchObject({ day: '2026-10-08' });
  });

  it('29.343 panning loads chunks through the graph\'s window callback and never the summary', async () => {
    const f = fake();
    render(<HomeTimeline {...props(f)} />);
    await ready();
    act(() => (lastGraph().onNeedWindow as (a: string, b: string) => void)('2026-10-01', '2026-10-30'));
    await waitFor(() => expect(f.getTimelineChunk).toHaveBeenCalled());
  });
});

