// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TimelineTrayItem } from '@gisik-nokma/domain';
import { TimelineTray } from '../../src/timeline-graph/tray.js';

afterEach(cleanup);
const item = (id: string, over: Partial<TimelineTrayItem> = {}): TimelineTrayItem => ({ id, workspaceId: 'W', projectId: 'P', key: `GN-${id}`, title: `Title ${id}`, draft: false, reason: 'no-dates', reachedBy: null, ...over });

describe('29.322 the tray', () => {
  it('29.322 heading, each reason as an action that names its field, the reached sentence, no sentence on an unlabelled row', () => {
    const open = vi.fn();
    const { container } = render(
      <TimelineTray
        onOpenField={open} total={3}
        items={[
          item('A', { reason: 'no-estimate', reachedBy: { decisionTicketId: 'D', decisionKey: 'GN-151', decisionTitle: 'Client decides', outcome: 'Needs rework' } }),
          item('B', { reason: 'no-dates' }),
          item('C', { reason: 'start-after-due', reachedBy: { decisionTicketId: 'D', decisionKey: 'GN-151', decisionTitle: '', outcome: 'Needs rework' } }),
        ]}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Not on the timeline yet' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add an estimate' }));
    expect(open).toHaveBeenLastCalledWith('A', 'estimate');
    const dates = screen.getAllByRole('button', { name: 'Add dates' });
    fireEvent.click(dates[0] as HTMLElement);
    expect(open).toHaveBeenLastCalledWith('B', 'dates');
    fireEvent.click(dates[1] as HTMLElement); // start-after-due reads as Add dates
    expect(open).toHaveBeenLastCalledWith('C', 'dates');
    expect(screen.getByText('Reached when GN-151 Client decides chooses Needs rework')).toBeTruthy();
    expect(screen.getByText('Reached when GN-151 chooses Needs rework')).toBeTruthy();
    const rows = container.querySelectorAll('.gn-tlg-tray-row');
    expect(rows[1]?.querySelector('.gn-tlg-tray-reached')).toBeNull(); // control: the unlabelled row
    expect(rows[0]?.querySelector('.gn-tlg-tray-reached')).not.toBeNull();
  });
  it('29.322 a draft row reads Draft; more rows show Show more; no rows and no total draws nothing', () => {
    const more = vi.fn();
    const { container, rerender } = render(<TimelineTray onOpenField={() => undefined} onMore={more} total={5} items={[item('A', { draft: true, key: null })]} />);
    expect(container.querySelector('.gn-tlg-tray-key')?.textContent).toBe('Draft');
    fireEvent.click(screen.getByRole('button', { name: 'Show more (4)' }));
    expect(more).toHaveBeenCalledOnce();
    rerender(<TimelineTray onOpenField={() => undefined} total={0} items={[]} />);
    expect(container.querySelector('.gn-tlg-tray')).toBeNull();
  });
  it('29.323 on a phone the tray is a disclosure, closed until opened', () => {
    render(<TimelineTray onOpenField={() => undefined} total={1} items={[item('A')]} disclosure />);
    const head = screen.getByRole('button', { name: 'Not on the timeline yet (1)' });
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Add dates' })).toBeNull();
    fireEvent.click(head);
    expect(head.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Add dates' })).toBeTruthy();
  });
});
