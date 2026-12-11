// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { decisionRead } from '@gisik-nokma/app-core/workflow-graph/testing';
import { centreOfNote, tapAt } from './support.js';
import { Providers } from '../../src/providers.js';
import { WorkflowPanel } from '../../src/workflow-graph/workflow-panel.js';
import { stubServices } from '../helpers/stub-services.js';

const dispose = vi.fn();
const push = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useParams: () => ({ workspaceId: 'w1' }),
  usePathname: () => '/w/w1',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('../../src/auth-client.js', () => ({
  authClient: {
    useSession: () => ({ data: { user: { id: 'user_kiro', name: 'Kiro' } }, isPending: false }),
    signOut: async () => ({ data: {}, error: null }),
  },
}));

// The browser runtime (a Worker, the shared camera, fonts) is replaced by the in-process set the view tests use.
vi.mock('../../src/workflow-graph/runtime.js', async () => {
  const { fakeDeps } = await import('./support.js');
  return { createRuntime: () => ({ ...fakeDeps(), dispose }) };
});

const props = { workspaceId: 'w1', ticketId: 'C', selected: null, onSelect: vi.fn(), onShowLinks: vi.fn() };

describe('29.262 the panel reads the ticket\'s flow and hands it to the view', () => {
  it('29.262 it asks getFlow for THIS workspace and ticket, draws what comes back, and ends the Worker when it unmounts', async () => {
    const getFlow = vi.fn(async () => decisionRead());
    const { container, unmount } = render(
      <Providers services={stubServices({ getFlow })}>
        <WorkflowPanel {...props} />
      </Providers>,
    );
    await waitFor(() => expect(container.querySelectorAll('.gn-flow-node')).toHaveLength(8));
    expect(getFlow).toHaveBeenCalledWith('w1', 'C');
    expect(dispose).not.toHaveBeenCalled();
    unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('29.262 a refused read (offline: getFlow rejects by name) says so and Try again asks again; control: the second answer draws', async () => {
    const getFlow = vi.fn().mockRejectedValueOnce(new Error('getFlow needs a connection')).mockResolvedValue(decisionRead());
    const { container } = render(
      <Providers services={stubServices({ getFlow })}>
        <WorkflowPanel {...props} />
      </Providers>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('The flow could not be loaded. getFlow needs a connection');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(container.querySelectorAll('.gn-flow-node')).toHaveLength(8));
    expect(getFlow).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('29.286 the passes name the person from the workspace roster', async () => {
    const getFlow = vi.fn(async () => decisionRead());
    const getMembers = vi.fn(async () => [{ id: 'u1', name: 'Ama Rangsa', role: 'member' }]);
    render(
      <Providers services={stubServices({ getFlow, getMembers })}>
        <WorkflowPanel {...props} selected="D" />
      </Providers>,
    );
    const passes = await screen.findByLabelText('Passes');
    await waitFor(() => expect(within(passes).getAllByRole('listitem')[0]).toHaveTextContent('Pass 1, Yes, chosen by Ama Rangsa, 25 Sep 11:40'));
    expect(getMembers).toHaveBeenCalledWith('w1');
  });

  it('29.274 Open note on a selected note goes to the note\'s own page', async () => {
    const getFlow = vi.fn(async () => decisionRead());
    const { container } = render(
      <Providers services={stubServices({ getFlow })}>
        <WorkflowPanel {...props} />
      </Providers>,
    );
    await waitFor(() => expect(container.querySelectorAll('.gn-flow-node')).toHaveLength(8));
    tapAt(container, centreOfNote(container, 'n2', 'A'), 1000);
    await userEvent.click(await screen.findByRole('button', { name: 'Open note' }));
    expect(push).toHaveBeenCalledWith('/notes/n2');
  });
});
