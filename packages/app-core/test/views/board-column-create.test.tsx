import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Board, ColumnCreateButton } from '../../src/index.js';
import type { BoardView } from '../../src/view-types.js';
import { boardCardSeed } from '../helpers/seed.js';

/**
 * R2 (2026-12-11): ONE "+ Create ticket" control at the BOTTOM of every creatable column, empty or not,
 * following `column.creatable` and nothing else (cases 13.2400-13.2404).
 */
type Column = BoardView['groups'][number]['columns'][number];
const col = (stateId: string, name: string, category: Column['category'], creatable: boolean, withCard: boolean): Column => ({
  stateId,
  name,
  category,
  blocked: false,
  creatable,
  cards: withCard ? [boardCardSeed({ ticketId: `01J9GTKA00000000000000${stateId.padEnd(4, '0')}`.slice(0, 26), title: `Card in ${name}` })] : [],
});
const board = (columns: Column[]): BoardView => ({
  projectId: 'prj_1',
  groups: [{ workflowId: 'wf-errand', workflowVersion: 1, workflowName: 'Errand', columns }],
});
const NAME = /^Create ticket in /;

describe('Board: the bottom Create ticket control (R2)', () => {
  it('13.2400 a creatable column HOLDING tickets shows the control after its cards, and it passes that column state (kills: missing on non-empty, wrong stateId)', async () => {
    const user = userEvent.setup();
    const calls: unknown[] = [];
    render(
      <Board
        board={board([col('todo', 'To do', 'open', true, true), col('doing', 'Doing', 'active', true, true)])}
        onOpenTicket={() => {}}
        onCreateTicket={(s) => calls.push(s)}
      />,
    );
    const doing = screen.getByRole('region', { name: 'Doing' });
    const button = within(doing).getByRole('button', { name: 'Create ticket in Doing' });
    // Bottom: the control follows the cards list in document order.
    const cards = doing.querySelector('.gn-board__cards') as HTMLElement;
    expect(cards.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(button);
    await user.click(within(screen.getByRole('region', { name: 'To do' })).getByRole('button', { name: NAME }));
    expect(calls).toEqual([
      { workflowId: 'wf-errand', stateId: 'doing' },
      { workflowId: 'wf-errand', stateId: 'todo' },
    ]);
  });

  it('13.2401 an empty creatable column keeps its message and has exactly ONE create control, not two', () => {
    render(<Board board={board([col('todo', 'To do', 'open', true, false)])} onOpenTicket={() => {}} onCreateTicket={() => {}} />);
    const todo = screen.getByRole('region', { name: 'To do' });
    expect(within(todo).getByText('No tickets in this column.')).toBeInTheDocument();
    expect(within(todo).getAllByRole('button', { name: NAME })).toHaveLength(1);
  });

  it('13.2402 a non-creatable column shows no control, empty or holding tickets; a creatable sibling still does (kills: shown on non-creatable)', () => {
    render(
      <Board
        board={board([
          col('backlog', 'Backlog', 'open', false, true),
          col('wait', 'Waiting', 'open', false, false),
          col('todo', 'To do', 'open', true, true),
        ])}
        onOpenTicket={() => {}}
        onCreateTicket={() => {}}
      />,
    );
    for (const name of ['Backlog', 'Waiting']) {
      expect(within(screen.getByRole('region', { name })).queryByRole('button', { name: NAME })).toBeNull();
    }
    expect(within(screen.getByRole('region', { name: 'To do' })).getByRole('button', { name: NAME })).toBeInTheDocument();
  });

  it('13.2403 a TERMINAL column follows the creatable flag, not its category: true gets the control, false does not', () => {
    for (const creatable of [true, false]) {
      const { unmount } = render(
        <Board board={board([col('done', 'Done', 'terminal', creatable, true)])} onOpenTicket={() => {}} onCreateTicket={() => {}} />,
      );
      const done = screen.getByRole('region', { name: 'Done' });
      expect(within(done).queryAllByRole('button', { name: 'Create ticket in Done' })).toHaveLength(creatable ? 1 : 0);
      unmount();
    }
  });

  it('13.2404 the shared ColumnCreateButton: absent without a handler, named for its state, reachable by keyboard', async () => {
    const user = userEvent.setup();
    let n = 0;
    const { rerender } = render(<ColumnCreateButton stateName="Doing" creatable onCreate={undefined} />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<ColumnCreateButton stateName="Doing" creatable onCreate={() => n++} />);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Create ticket in Doing' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(n).toBe(1);
    rerender(<ColumnCreateButton stateName="Doing" creatable={false} onCreate={() => n++} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
