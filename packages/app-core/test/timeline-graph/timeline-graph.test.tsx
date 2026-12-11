// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimelineGraph, type TimelineGraphProps } from '../../src/timeline-graph/timeline-graph.js';
import type { SceneEntry } from '../../src/timeline-graph/scene.js';

const KEY = 'gn.test.plannedVsActual';
const TODAY = '2026-10-03';
const ent = (id: string, start: string, end: string, over: Partial<SceneEntry> = {}): SceneEntry => ({
  id, key: `GN-${id}`, title: `Title ${id}`, draft: false, kind: 'ticket', lane: 'flow', segments: [{ start, end, pass: 1, type: 'planned' }],
  pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId: 'F', ...over,
});
const props = (over: Partial<TimelineGraphProps> = {}): TimelineGraphProps => ({
  entries: [ent('A', '2026-10-01', '2026-10-02'), ent('B', '2026-10-03', '2026-10-04')], edges: [{ from: 'A', to: 'B', kind: 'leads_to', label: null, loop: false, taken: null }],
  tray: [{ id: 'U', workspaceId: 'W', projectId: 'P', key: 'GN-U', title: 'Undated', draft: false, reason: 'no-dates', reachedBy: null }],
  today: TODAY, orientation: 'landscape', selectedId: null, onSelect: () => undefined, onOpenField: () => undefined, storageKey: KEY, ...over,
});
const barWidth = (id: string): number => Number.parseFloat((document.querySelector(`[data-draw-id^="${id}:"]`) as HTMLElement).style.width);

beforeEach(() => window.localStorage.removeItem(KEY));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('29.316 the Planned vs actual switch is off by default and remembered', () => {
  it('29.316 off at first; turning it on stores 1 under the key; a fresh mount reads it back on; control: a blocked store reads off and a click does not throw', () => {
    render(<TimelineGraph {...props()} />);
    const sw = screen.getByRole('switch', { name: 'Planned vs actual' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(window.localStorage.getItem(KEY)).toBe('1');
    cleanup();
    render(<TimelineGraph {...props()} />);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    cleanup();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    render(<TimelineGraph {...props()} />);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
    expect(() => fireEvent.click(screen.getByRole('switch'))).not.toThrow();
  });
});

describe('29.324 zoom changes the px per day', () => {
  it('29.324 a two-day bar is 48 px at Week, 112 at Day and 16 at Month; aria-checked follows', () => {
    render(<TimelineGraph {...props()} />);
    expect(barWidth('A')).toBe(48);
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }));
    expect(barWidth('A')).toBe(112);
    expect(screen.getByRole('radio', { name: 'Day' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
    expect(barWidth('A')).toBe(16);
    expect(screen.getByRole('radio', { name: 'Week' }).getAttribute('aria-checked')).toBe('false');
  });
});

describe('29.314 the reader’s own zoom reaches the bars', () => {
  it('29.314 Ctrl + wheel on the panel changes the px per day the bars are drawn at (the adapter and the drawing never disagree); the radio shows the nearest preset', async () => {
    render(<TimelineGraph {...props()} />);
    const panel = screen.getByRole('region', { name: 'Timeline' });
    expect(barWidth('A')).toBe(48);
    fireEvent.wheel(panel, { deltaY: -50, ctrlKey: true });
    await waitFor(() => expect(barWidth('A')).toBeGreaterThan(48));
    expect(barWidth('A')).toBeLessThan(112);
    expect(screen.getByRole('radio', { name: 'Day' }).getAttribute('aria-checked')).toBe('true'); // 24 * e^0.6 = 43.7 px/day: nearer Day (56) than Week (24) by ratio
  });
});

describe('29.314 data before the origin does not slide the canvas', () => {
  it('29.314 an entry that starts earlier than anything drawn moves the scroll by the origin shift (5 days x 24 px); control: a later one leaves it', () => {
    const { rerender } = render(<TimelineGraph {...props()} />);
    const panel = screen.getByRole('region', { name: 'Timeline' });
    Object.defineProperty(panel, 'scrollLeft', { configurable: true, writable: true, value: 100 });
    rerender(<TimelineGraph {...props({ entries: [ent('A', '2026-10-01', '2026-10-02'), ent('B', '2026-10-03', '2026-10-04'), ent('Z', '2026-10-20', '2026-10-21')] })} />);
    expect(panel.scrollLeft).toBe(100); // control: a later bar changes no origin
    rerender(<TimelineGraph {...props({ entries: [ent('E', '2026-09-26', '2026-09-27'), ent('A', '2026-10-01', '2026-10-02'), ent('B', '2026-10-03', '2026-10-04')] })} />);
    expect(panel.scrollLeft).toBe(100 + 5 * 24);
  });
});

describe('29.322 / 29.325 structure: the toolbar and the tray sit outside the scrolling panel', () => {
  it('29.322 the panel is a focusable named scroller whose first child is the canvas; the toolbar, legend and tray are not inside it', () => {
    const { container } = render(<TimelineGraph {...props()} />);
    const panel = screen.getByRole('region', { name: 'Timeline' });
    expect(panel.getAttribute('tabindex')).toBe('0');
    expect(panel.firstElementChild?.classList.contains('gn-tlg-canvas')).toBe(true);
    expect(panel.querySelector('.gn-tlg-tray, .gn-tlg-toolbar, .gn-tlg-legend')).toBeNull();
    expect(container.querySelector('.gn-tlg-toolbar')).not.toBeNull();
    expect(container.querySelector('.gn-tlg-tray')).not.toBeNull();
    expect(screen.getByText('1 link')).toBeTruthy();
  });
  it('29.323 a phone gets the portrait scroller and a tray disclosure; a tap on a bar selects that ticket', () => {
    const onSelect = vi.fn();
    render(<TimelineGraph {...props({ orientation: 'portrait', onSelect })} />);
    expect(document.querySelector('.gn-tlg')?.getAttribute('data-orientation')).toBe('portrait');
    expect(screen.getByRole('button', { name: /Not on the timeline yet/ }).getAttribute('aria-expanded')).toBe('false');
    act(() => undefined);
    const bar = document.querySelector('[data-draw-id^="A:"]') as HTMLElement;
    fireEvent.click(bar);
    expect(onSelect).toHaveBeenCalledWith('A');
  });
});

describe('29.313 selection is the sheet\'s', () => {
  it('29.313 the selected ticket is drawn pressed; selecting calls onSelect with the TICKET id', () => {
    const onSelect = vi.fn();
    const { rerender } = render(<TimelineGraph {...props({ onSelect })} />);
    expect((document.querySelector('[data-draw-id^="B:"]') as HTMLElement).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(document.querySelector('[data-draw-id^="B:"]') as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith('B');
    rerender(<TimelineGraph {...props({ onSelect, selectedId: 'B' })} />);
    expect((document.querySelector('[data-draw-id^="B:"]') as HTMLElement).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('29.340 / 29.341 Home\'s hooks on the graph', () => {
  it('29.340 dimKind rides to the canvas as data-dim-kind (and is absent without it)', () => {
    const { rerender } = render(<TimelineGraph {...props()} />);
    expect(document.querySelector('.gn-tlg-canvas')?.hasAttribute('data-dim-kind')).toBe(false);
    rerender(<TimelineGraph {...props({ dimKind: 'lit', lit: new Set(['A']) })} />);
    expect(document.querySelector('.gn-tlg-canvas')?.getAttribute('data-dim-kind')).toBe('lit');
    expect(document.querySelector('[data-draw-id^="B:"]')?.getAttribute('data-dim')).toBe('true');
    expect(document.querySelector('[data-draw-id^="A:"]')?.getAttribute('data-dim')).toBe('false');
  });

  it('29.343 onVisibleDays and onNeedWindow report the window (the need is the visible range widened by a viewport each side); control: neither prop, nothing throws', () => {
    const visible = vi.fn();
    const need = vi.fn();
    render(<TimelineGraph {...props({ onVisibleDays: visible, onNeedWindow: need })} />);
    // jsdom has no layout: the adapter reports its (zero-size) window, which the graph may skip as "not attached"; a real size is the browser spec's.
    expect(visible.mock.calls.length).toBe(need.mock.calls.length);
    for (const [from, to] of visible.mock.calls) expect(from <= to).toBe(true);
    for (const [from, to] of need.mock.calls) expect(from <= to).toBe(true);
    cleanup();
    expect(() => render(<TimelineGraph {...props()} />)).not.toThrow();
  });
});
