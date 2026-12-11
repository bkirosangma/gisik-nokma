import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { mapProvenance } from '../../src/online/mappers.js';
import { formatCardProvenance } from '../../src/provenance.js';
import type { BoardGroup, BoardView } from '../../src/view-types.js';
import { Board } from '../../src/views/board.js';
import { boardCardSeed, claim } from '../helpers/seed.js';

/**
 * Born-finished card line (task born-finished-card-line, 13.2412 / 13.2413): the card's provenance line says "Created
 * in <State> by …" for a ticket whose state claim is its creation (initial state or born finished) and "Moved to <State>
 * by …" otherwise; an old payload without `via` reads as a move.
 */
afterEach(cleanup);

function boardWith(stateId: string, name: string, category: 'open' | 'terminal', via: 'created' | 'moved' | undefined): BoardView {
  const group: BoardGroup = {
    workflowId: 'wf-errand',
    workflowVersion: 1,
    workflowName: 'Errand',
    columns: [
      {
        stateId,
        name,
        category,
        blocked: false,
        creatable: category !== 'terminal',
        cards: [boardCardSeed({ stateProvenance: claim(via === undefined ? {} : { via }) })],
      },
    ],
  };
  return { projectId: 'prj_1', groups: [group] };
}

describe('13.2412 the board card line names the event behind the state', () => {
  it('13.2412 a born-finished card reads "Created in Done by …", an initial-state card "Created in To do by …", never "Moved to"', () => {
    const done = render(<Board board={boardWith('done', 'Done', 'terminal', 'created')} onOpenTicket={() => {}} today="2026-10-02" />);
    expect(screen.getByRole('button', { name: 'Created in Done by Anselma Marak on 19 Aug' })).toBeInTheDocument();
    expect(screen.queryByText(/Moved to/)).toBeNull();
    done.unmount();
    render(<Board board={boardWith('todo', 'To do', 'open', 'created')} onOpenTicket={() => {}} today="2026-10-02" />);
    expect(screen.getByRole('button', { name: 'Created in To do by Anselma Marak on 19 Aug' })).toBeInTheDocument();
    expect(screen.queryByText(/Moved to/)).toBeNull();
  });

  it('13.2412 CONTROL: a moved claim, and a claim with NO via (an older server), still read "Moved to Done by …"', () => {
    expect(formatCardProvenance('Done', claim({ via: 'moved' }), '2026-10-02')).toBe('Moved to Done by Anselma Marak on 19 Aug');
    expect(formatCardProvenance('Done', claim(), '2026-10-02')).toBe('Moved to Done by Anselma Marak on 19 Aug');
    expect(formatCardProvenance('Done', claim({ via: 'created' }), undefined, true)).toBe('Created in Done by Anselma Marak on 19 Aug 2026');
  });
});

describe('13.2413 the wire mapper tolerates an absent via', () => {
  const wire = { actorId: 'user_anselma', clientTime: '2026-08-19T09:58:12.000Z', serverTime: '2026-08-19T10:00:00.000Z', cause: null };
  it('13.2413 via created is kept; absent, moved and an unknown value all map to no via (read as a move) without throwing', () => {
    expect(mapProvenance({ ...wire, via: 'created' }, 'p').via).toBe('created');
    expect(mapProvenance(wire, 'p').via).toBeUndefined();
    expect(mapProvenance({ ...wire, via: 'moved' }, 'p').via).toBeUndefined();
    expect(mapProvenance({ ...wire, via: 7 }, 'p').via).toBeUndefined();
  });
});
