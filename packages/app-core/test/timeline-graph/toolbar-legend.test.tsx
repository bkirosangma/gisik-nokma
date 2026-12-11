// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimelineLegend } from '../../src/timeline-graph/legend.js';
import { TimelineToolbar } from '../../src/timeline-graph/toolbar.js';
import { TimelineTray } from '../../src/timeline-graph/tray.js';

afterEach(cleanup);
const props = (over: Partial<Parameters<typeof TimelineToolbar>[0]> = {}) => ({ ppd: 24, onZoom: vi.fn(), onToday: vi.fn(), plannedVsActual: false, onTogglePlanned: vi.fn(), linkCount: 2, ...over });

describe('29.324 toolbar and legend copy', () => {
  it('29.324 the toolbar has Today, the zoom radio group, the switch (off by default) and the links chip; zoom follows ppd', () => {
    const p = props();
    const { rerender } = render(<TimelineToolbar {...p} />);
    expect(screen.getByRole('button', { name: 'Today' })).toBeTruthy();
    const group = screen.getByRole('radiogroup', { name: 'Timeline zoom' });
    expect(group).toBeTruthy();
    const checked = () => screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent);
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Day', 'Week', 'Month']);
    expect(checked()).toEqual(['Week']);
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }));
    expect(p.onZoom).toHaveBeenCalledWith('day');
    rerender(<TimelineToolbar {...p} ppd={56} />);
    expect(checked()).toEqual(['Day']);
    rerender(<TimelineToolbar {...p} ppd={8} />);
    expect(checked()).toEqual(['Month']);
    const sw = screen.getByRole('switch', { name: 'Planned vs actual' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(p.onTogglePlanned).toHaveBeenCalledWith(true);
    expect(screen.getByText('2 links')).toBeTruthy();
    rerender(<TimelineToolbar {...p} linkCount={1} plannedVsActual />);
    expect(screen.getByText('1 link')).toBeTruthy();
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(p.onToday).toHaveBeenCalledOnce();
  });
  it('29.324 the legend lists three entries, and Waits for all incoming only when a node has the switch on (control, same it)', () => {
    const { container, rerender } = render(<TimelineLegend waitsForAll={false} />);
    expect([...container.querySelectorAll('li')].map((l) => l.textContent)).toEqual(['✓Done (actual dates)', '▶In progress (actual start)', 'Not started (planned dates)']);
    rerender(<TimelineLegend waitsForAll />);
    expect([...container.querySelectorAll('li')].map((l) => l.textContent).at(-1)).toBe('Waits for all incoming');
  });
  it('29.331 the legend lists each Not-taken row only with its flag; control: both false is exactly the 29.324 rows', () => {
    const rows = (nt: { worked: boolean; stub: boolean }) => {
      const { container, unmount } = render(<TimelineLegend waitsForAll={false} notTaken={nt} />);
      const out = [...container.querySelectorAll('li')].map((l) => l.textContent);
      unmount();
      return out;
    };
    const base = ['✓Done (actual dates)', '▶In progress (actual start)', 'Not started (planned dates)'];
    expect(rows({ worked: false, stub: false })).toEqual(base);
    expect(rows({ worked: true, stub: false })).toEqual([...base, 'Not taken, after its work']);
    expect(rows({ worked: false, stub: true })).toEqual([...base, 'Not taken, never started']);
    expect(rows({ worked: true, stub: true })).toEqual([...base, 'Not taken, after its work', 'Not taken, never started']);
  });
  it('29.324 nothing in the toolbar, legend or tray is named Earlier, Later, Previous or Next (control: the same scan reads Today and Timeline zoom)', () => {
    const { container } = render(
      <div>
        <TimelineToolbar {...props()} />
        <TimelineLegend waitsForAll />
        <TimelineTray onOpenField={() => undefined} total={1} items={[{ id: 'A', workspaceId: 'W', projectId: 'P', key: 'GN-A', title: 'A', draft: false, reason: 'no-dates', reachedBy: null }]} />
      </div>,
    );
    const names = [...container.querySelectorAll<HTMLElement>('button, [role], [aria-label]')].flatMap((el) => [el.getAttribute('aria-label') ?? '', el.tagName === 'BUTTON' ? (el.textContent ?? '') : '']).filter(Boolean);
    expect(names).toContain('Today');
    expect(names).toContain('Timeline zoom');
    expect(names.filter((n) => /^(earlier|later|previous|next)$/i.test(n.trim()))).toEqual([]);
  });
});
