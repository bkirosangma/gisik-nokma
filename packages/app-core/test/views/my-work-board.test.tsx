import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MyWorkBoard, type MyWorkBoardCreate } from '../../src/index.js';
import type { AttentionItem, BoardView, WorkItem } from '../../src/view-types.js';
import type { WorkspaceGroup } from '../../src/views/my-work-global.js';
import { createFakeDataSource } from '../helpers/fake-data-source.js';
import { boardCardSeed, claim } from '../helpers/seed.js';

/**
 * My work as a board (spec R3, 2026-12-11): cases 30.070-30.075. A project's own board read gives the COLUMNS; the cards are
 * the viewer's rows only.
 */
const WS = '01J9WSALPHA000000000000000';
const PRJ = '01J9PMANGO0000000000000000';
const MINE = '01J9TMINE00000000000000000';
const OTHER = '01J9TOTHERS0000000000000000';

type Column = BoardView['groups'][number]['columns'][number];
const column = (stateId: string, name: string, category: Column['category'], creatable: boolean, cards: string[] = []): Column => ({
  stateId,
  name,
  category,
  blocked: false,
  creatable,
  cards: cards.map((id) => boardCardSeed({ ticketId: id, title: `board copy of ${id}`, key: 'MG-1' })),
});
const BOARD: BoardView = {
  projectId: PRJ,
  groups: [
    {
      workflowId: 'wf-errand',
      workflowVersion: 1,
      workflowName: 'Software delivery',
      columns: [
        column('backlog', 'Backlog', 'open', false),
        column('todo', 'To do', 'open', true, [MINE]),
        // OTHER sits on the project board in Doing but is NOT in the viewer's set: it must never be drawn.
        column('doing', 'Doing', 'active', true, [OTHER]),
        column('done', 'Done', 'terminal', true),
      ],
    },
  ],
};

const item = (ticketId: string, title: string, stateId: string, stateName: string, over: Partial<WorkItem> = {}): WorkItem => ({
  ticketId,
  workspaceId: WS,
  projectId: PRJ,
  projectName: 'Mango',
  title,
  stateId,
  stateName,
  stateCategory: stateId === 'todo' ? 'open' : 'active',
  stateProvenance: claim({ serverTime: '2026-12-08T04:00:00.000Z' }),
  dueDate: null,
  ...over,
});
const GROUPS = (items: WorkItem[]): WorkspaceGroup<WorkItem>[] => [
  { workspaceId: WS, workspaceName: 'Alpha Works', projects: [{ projectId: PRJ, projectName: 'Mango', items }] },
];

function mount(items: WorkItem[], extra: { attention?: AttentionItem[]; onCreate?: (s: MyWorkBoardCreate) => void } = {}) {
  const source = createFakeDataSource({ getBoard: async () => BOARD });
  render(
    <MyWorkBoard
      dataSource={source}
      groups={GROUPS(items)}
      attention={extra.attention ?? []}
      onOpenTicket={() => {}}
      onCreateTicket={extra.onCreate ?? (() => {})}
      projectHref={(w, p) => `/w/${w}/p/${p}`}
      today="2026-12-11"
    />,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('My work board (R3)', () => {
  it('30.070 workspace band, project block with its workflow chip and link, and the states as columns in the workflow order with counts', async () => {
    mount([item(MINE, 'Tag the scans', 'todo', 'To do', { dueDate: { date: '2026-12-18', claim: claim() } })]);
    const band = await screen.findByRole('region', { name: 'Alpha Works workspace' });
    expect(within(band).getByText('1 project, 1 ticket')).toBeInTheDocument();
    expect(await within(band).findByText('Workflow: Software delivery')).toBeInTheDocument();
    expect(within(band).getByRole('link', { name: 'Open project board →' })).toHaveAttribute('href', `/w/${WS}/p/${PRJ}`);
    const names = within(band).getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(names).toEqual(['Backlog', 'To do', 'Doing', 'Done']);
    const todo = within(band).getByRole('region', { name: 'To do' });
    expect(within(todo).getByText('Tag the scans')).toBeInTheDocument();
    expect(within(todo).getByText('MG-1')).toBeInTheDocument();
    expect(within(todo).getByText('Due 18 Dec')).toBeInTheDocument();
    expect(within(band).getAllByText('Nothing here.')).toHaveLength(3);
  });

  it('30.071 shows ONLY the viewer rows: a ticket on the project board that is not in the set is not drawn (kills: board shows a ticket outside the Show set)', async () => {
    mount([item(MINE, 'Tag the scans', 'todo', 'To do')]);
    await screen.findByText('Tag the scans');
    expect(screen.queryByText(/board copy of/)).toBeNull();
    expect(screen.queryByText(OTHER)).toBeNull();
    const doing = screen.getByRole('region', { name: 'Doing' });
    expect(within(doing).getByText('Nothing here.')).toBeInTheDocument();
    expect(doing).toHaveTextContent('0');
  });

  it('30.072 the + Create ticket sits at the bottom of every CREATABLE column only, and passes workspace, project, workflow and state (kills: a non-creatable column shows the +)', async () => {
    const user = userEvent.setup();
    const calls: MyWorkBoardCreate[] = [];
    mount([item(MINE, 'Tag the scans', 'todo', 'To do')], { onCreate: (s) => calls.push(s) });
    await screen.findByText('Tag the scans');
    expect(within(screen.getByRole('region', { name: 'Backlog' })).queryByRole('button', { name: /^Create ticket in/ })).toBeNull();
    const todo = screen.getByRole('region', { name: 'To do' });
    const button = within(todo).getByRole('button', { name: 'Create ticket in To do' });
    expect(todo.querySelector('.gn-board__cards')!.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(button);
    await user.click(within(screen.getByRole('region', { name: 'Done' })).getByRole('button', { name: 'Create ticket in Done' }));
    expect(calls).toEqual([
      { workspaceId: WS, projectId: PRJ, workflowId: 'wf-errand', stateId: 'todo' },
      { workspaceId: WS, projectId: PRJ, workflowId: 'wf-errand', stateId: 'done' },
    ]);
  });

  it('30.073 a card carries its due or started line and the strongest attention flag', async () => {
    mount([item(MINE, 'Tag the scans', 'todo', 'To do'), item(OTHER, 'Review the brief', 'doing', 'Doing')], {
      attention: [
        { kind: 'due-soon', ticketId: OTHER, workspaceId: WS, projectId: PRJ, title: 'x', reason: 'r', claim: null },
        { kind: 'overdue', ticketId: OTHER, workspaceId: WS, projectId: PRJ, title: 'x', reason: 'r', claim: null },
      ],
    });
    const doing = within(await screen.findByRole('region', { name: 'Doing' }));
    await waitFor(() => expect(doing.getByText('Review the brief')).toBeInTheDocument());
    expect(doing.getByText('Started 8 Dec')).toBeInTheDocument();
    expect(doing.getByText('Overdue')).toBeInTheDocument();
    expect(doing.queryByText('Due soon')).toBeNull();
    expect(within(screen.getByRole('region', { name: 'To do' })).queryByText('Overdue')).toBeNull();
  });

  it('30.074 phone: the states are tabs with counts ("Doing" and its count), the chosen state shows its cards and the + at the end', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const user = userEvent.setup();
    const calls: MyWorkBoardCreate[] = [];
    mount([item(MINE, 'Tag the scans', 'todo', 'To do'), item(OTHER, 'Review the brief', 'doing', 'Doing')], { onCreate: (s) => calls.push(s) });
    const tabs = within(await screen.findByRole('tablist', { name: 'States' })).getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Backlog 0', 'To do 1', 'Doing 1', 'Done 0']);
    // The first state holding a card is chosen.
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    await user.click(tabs[2]!);
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByText('Review the brief')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Create ticket in Doing' }));
    expect(calls).toEqual([{ workspaceId: WS, projectId: PRJ, workflowId: 'wf-errand', stateId: 'doing' }]);
    // Backlog tab: no +.
    await user.click(tabs[0]!);
    expect(within(screen.getByRole('tabpanel')).queryByRole('button', { name: /^Create ticket in/ })).toBeNull();
  });

  it('30.075 a ticket the project board read hides is still drawn, in its own state column (the list shows it, so the board does)', async () => {
    mount([item('01J9THIDDEN000000000000000', 'Hidden epic', 'doing', 'Doing')]);
    const doing = within(await screen.findByRole('region', { name: 'Doing' }));
    await waitFor(() => expect(doing.getByText('Hidden epic')).toBeInTheDocument());
  });
});
