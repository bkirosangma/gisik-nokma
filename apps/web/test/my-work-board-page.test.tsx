import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SubmittedEvent, TicketTypeDef, WorkflowDef } from '@gisik-nokma/domain';
import type { BoardView, MyWorkView, WorkItem, WorkspaceRef } from '@gisik-nokma/app-core';
import { createClientStateCache } from '@gisik-nokma/app-core';
import { Providers } from '../src/providers.js';
import { clearMyWorkspacesCache } from '../src/use-my-workspaces.js';
import { clearWorkspaceNameCache } from '../src/use-workspace-name.js';
import { stubServices } from './helpers/stub-services.js';

/**
 * The global My work page as a BOARD (spec R3, 2026-12-11): cases 30.081-30.084. Board | List switch (Board by default,
 * remembered per browser), the board's columns from the project's own workflow, create from a column with the signed-in
 * person preselected as the assignee.
 */
const W1 = '01J9WSALPHA000000000000000';
const P1 = '01J9PMANGO0000000000000000';
const T1 = '01J9TMINE00000000000000000';
const ME = '01J9USER000000000000000000';
const OTHER = '01J9USER000000000000000001';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  useParams: () => ({}),
  usePathname: () => '/my-work',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('../src/auth-client.js', () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: ME, name: 'Anselma Marak' } }, isPending: false }),
    signOut: async () => ({ data: {}, error: null }),
  },
}));

import GlobalMyWorkPage from '../app/my-work/page.js';

const CLAIM = { actorId: ME, actorName: 'Anselma Marak', clientTime: '2026-12-08T04:00:00.000Z', serverTime: '2026-12-08T04:00:01.000Z', cause: null };
const WF: WorkflowDef = {
  id: 'wf-errand',
  version: 1,
  name: 'Errand',
  initialStateId: 'todo',
  states: [
    { id: 'todo', name: 'To do', category: 'open' },
    { id: 'doing', name: 'Doing', category: 'active' },
    { id: 'done', name: 'Done', category: 'terminal' },
  ],
  transitions: [{ from: '*', to: 'todo', rules: [] }],
};
const TYPES: TicketTypeDef[] = [{ id: 'task', name: 'Task', icon: 'check', rank: 3, workflowId: WF.id, fields: [] }];
const ALPHA: WorkspaceRef = {
  id: W1,
  name: 'Alpha Works',
  prefix: 'WS',
  role: 'member',
  archived: false,
  memberCount: 2,
  nameRestrictedProjectCount: 0,
  projects: [{ id: P1, name: 'Mango', prefix: 'MG', archived: false, ticketCount: 1, blockedCount: 0 }],
};
const col = (stateId: string, name: string, category: 'open' | 'active' | 'terminal', creatable: boolean) => ({
  stateId,
  name,
  category,
  blocked: false,
  creatable,
  cards: [],
});
const BOARD: BoardView = {
  projectId: P1,
  groups: [
    {
      workflowId: WF.id,
      workflowVersion: 1,
      workflowName: 'Errand',
      columns: [col('backlog', 'Backlog', 'open', false), col('todo', 'To do', 'open', true), col('doing', 'Doing', 'active', true), col('done', 'Done', 'terminal', false)],
    },
  ],
};
const MINE: WorkItem = {
  ticketId: T1,
  workspaceId: W1,
  projectId: P1,
  projectName: 'Mango',
  title: 'File the return',
  stateId: 'todo',
  stateName: 'To do',
  stateCategory: 'open',
  stateProvenance: CLAIM,
  dueDate: null,
};
const VIEW: MyWorkView = { assigned: [MINE], inTransit: [], contested: [], shared: [] };

function mount(ingested: SubmittedEvent[] = [], afterCreate?: WorkItem) {
  let created = false;
  const services = stubServices({
    getMyWorkspaces: async () => [ALPHA],
    getAttention: async () => [],
    getMyWork: async () => (created && afterCreate !== undefined ? { ...VIEW, assigned: [...VIEW.assigned, afterCreate] } : VIEW),
    getMyWorkPreferences: async () => ({ show: ['created', 'assigned'], grouping: 'workspace-project' }),
    putMyWorkPreferences: async (doc) => doc,
    getBoard: async () => BOARD,
    getTicketTypes: async () => TYPES,
    getWorkflowDef: async () => WF,
    getMembers: async () => [
      { id: ME, name: 'Anselma Marak', role: 'owner' },
      { id: OTHER, name: 'Banchan Sangma', role: 'member' },
    ],
    getActorNames: async () => [],
    getTickets: async () => ({ projectId: P1, rows: [] }),
  });
  services.dataSource.ingest = async (events) => {
    ingested.push(...events);
    created = true;
    return events.map((event) => ({ status: 'committed' as const, eventId: event.id, seq: 1, serverTime: '2026-12-11T09:00:00.000Z' }));
  };
  services.cache = createClientStateCache();
  return render(
    <Providers services={services}>
      <GlobalMyWorkPage />
    </Providers>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearMyWorkspacesCache();
  clearWorkspaceNameCache();
  push.mockClear();
});
afterEach(() => cleanup());

describe('My work page: Board | List', () => {
  it('30.081 opens on the Board: the project block, its workflow states as columns, the ticket card; the list section is not drawn twice', async () => {
    mount();
    const band = await screen.findByRole('region', { name: 'Alpha Works workspace' });
    expect(await within(band).findByText('Workflow: Errand')).toBeInTheDocument();
    expect(within(within(band).getByRole('region', { name: 'To do' })).getByText('File the return')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Assigned to me' })).toHaveLength(1);
    expect(screen.getByRole('radio', { name: 'Board' })).toHaveAttribute('aria-checked', 'true');
    // The claims sections stay below, unchanged.
    expect(screen.getByRole('region', { name: 'My claims in transit' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'My contested claims' })).toBeInTheDocument();
  });

  it('30.082 choosing List shows today\'s list (no columns) and is remembered per browser; a remount opens List; throwing storage falls back to the Board', async () => {
    const user = userEvent.setup();
    const first = mount();
    await screen.findByRole('region', { name: 'Alpha Works workspace' });
    await user.click(screen.getByRole('radio', { name: 'List' }));
    expect(await screen.findByRole('button', { name: 'File the return' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'To do' })).toBeNull();
    expect(window.localStorage.getItem('gn:my-work:layout')).toBe('list');
    first.unmount();
    mount();
    expect(await screen.findByRole('button', { name: 'File the return' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'To do' })).toBeNull();
    cleanup();
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    mount();
    expect(await screen.findByRole('region', { name: 'Alpha Works workspace' })).toBeInTheDocument();
    spy.mockRestore();
  });

  it('30.083 + Create ticket in a column opens the dialog on that project, workflow and state with the signed-in person as assignee; a non-creatable column has no +', async () => {
    const user = userEvent.setup();
    mount();
    const band = await screen.findByRole('region', { name: 'Alpha Works workspace' });
    await within(band).findByText('Workflow: Errand');
    expect(within(within(band).getByRole('region', { name: 'Backlog' })).queryByRole('button', { name: /^Create ticket in/ })).toBeNull();
    expect(within(within(band).getByRole('region', { name: 'Done' })).queryByRole('button', { name: /^Create ticket in/ })).toBeNull();
    await user.click(within(within(band).getByRole('region', { name: 'Doing' })).getByRole('button', { name: 'Create ticket in Doing' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('combobox', { name: 'Assignee' })).toHaveValue('Anselma Marak');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: /Starting status/ })).toHaveTextContent('Doing'));
  });

  it('30.084 creating from My work files the ticket assigned to the signed-in person in the clicked state (kills: create from My work without self-assign)', async () => {
    const user = userEvent.setup();
    const ingested: SubmittedEvent[] = [];
    mount(ingested);
    const band = await screen.findByRole('region', { name: 'Alpha Works workspace' });
    await within(band).findByText('Workflow: Errand');
    await user.click(within(within(band).getByRole('region', { name: 'Doing' })).getByRole('button', { name: 'Create ticket in Doing' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Title'), 'Tag the scans');
    await user.click(within(dialog).getByRole('button', { name: 'Create ticket' }));
    await waitFor(() => expect(ingested.length).toBeGreaterThan(0));
    const created = ingested.find((event) => event.type === 'ticket.created');
    expect(created?.payload).toMatchObject({ title: 'Tag the scans', assigneeId: ME, projectId: P1 });
  });

  it('30.090 after creating from a column the board re-asks its reads and the new card appears in that column', async () => {
    const user = userEvent.setup();
    const fresh: WorkItem = { ...MINE, ticketId: '01J9TNEWCARD0000000000000A', title: 'Tag the scans', stateId: 'doing', stateName: 'Doing', stateCategory: 'active' };
    mount([], fresh);
    const band = await screen.findByRole('region', { name: 'Alpha Works workspace' });
    await within(band).findByText('Workflow: Errand');
    const doing = within(band).getByRole('region', { name: 'Doing' });
    expect(within(doing).queryByText('Tag the scans')).toBeNull();
    await user.click(within(doing).getByRole('button', { name: 'Create ticket in Doing' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Title'), 'Tag the scans');
    await user.click(within(dialog).getByRole('button', { name: 'Create ticket' }));
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Doing' })).getByText('Tag the scans')).toBeInTheDocument());
  });
});
