import { fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NewTicketDialog } from '../../src/views/new-ticket-dialog.js';

/**
 * My work's create (spec R3, 2026-12-11): the dialog opens with the signed-in person as the assignee, who can change it to
 * another member or to nobody before creating; with no default (the project board) it opens on nobody. Cases 30.076-30.079.
 */
beforeEach(() => window.localStorage.clear());

const ME = '01J9USER000000000000000000';
const OTHER = '01J9USER000000000000000001';
const TYPES = [{ id: 'task', name: 'Task', rank: 3, workflowId: 'wf-errand' }];
const PEOPLE = [
  { id: ME, name: 'Anselma Marak' },
  { id: OTHER, name: 'Banchan Sangma' },
];

function mount(extra: { defaultAssigneeId?: string; candidates?: typeof PEOPLE; unavailable?: string } = {}) {
  const onCreate = vi.fn();
  render(
    <NewTicketDialog
      open
      userId={ME}
      workspaceId="ws_1"
      typeOptions={TYPES}
      parentCandidates={[]}
      assigneeCandidates={extra.candidates ?? PEOPLE}
      {...(extra.unavailable === undefined ? {} : { assigneeCandidatesUnavailable: extra.unavailable })}
      {...(extra.defaultAssigneeId === undefined ? {} : { defaultAssigneeId: extra.defaultAssigneeId })}
      workflowStates={() => null}
      onCreate={onCreate}
      onClose={() => undefined}
    />,
  );
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Tag the scans' } });
  return onCreate;
}
const create = () => fireEvent.click(screen.getByRole('button', { name: 'Create ticket' }));

describe('new-ticket dialog: default assignee (R3)', () => {
  it('30.076 opens on the default assignee and creates the ticket assigned to them (kills: create from My work without self-assign)', () => {
    const onCreate = mount({ defaultAssigneeId: ME });
    expect(screen.getByRole('combobox', { name: 'Assignee' })).toHaveValue('Anselma Marak');
    create();
    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ assigneeId: ME }));
  });

  it('30.077 the default can be changed to another member, or back to nobody, before creating', async () => {
    const user = userEvent.setup();
    const first = mount({ defaultAssigneeId: ME });
    await user.click(screen.getByRole('combobox', { name: 'Assignee' }));
    await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Banchan Sangma' }));
    create();
    expect(first).toHaveBeenLastCalledWith(expect.objectContaining({ assigneeId: OTHER }));
    await user.click(screen.getByRole('combobox', { name: 'Assignee' }));
    await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Unassigned' }));
    create();
    expect(first).toHaveBeenLastCalledWith(expect.objectContaining({ assigneeId: null }));
  });

  it('30.078 with no default (the project board) nobody is assigned', () => {
    const onCreate = mount();
    expect(screen.getByRole('combobox', { name: 'Assignee' })).toHaveValue('Unassigned');
    create();
    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ assigneeId: null }));
  });

  it('30.079 a default the roster does not name, or a roster that could not load, leaves nobody assigned (never an id the picker cannot show)', () => {
    const notListed = mount({ defaultAssigneeId: '01J9USERNOTINROSTER00000000' });
    create();
    expect(notListed).toHaveBeenCalledWith(expect.objectContaining({ assigneeId: null }));
  });

  it('30.080 (roster refused) the assignee is nobody', () => {
    const refused = mount({ defaultAssigneeId: ME, unavailable: 'HTTP 500' });
    create();
    expect(refused).toHaveBeenCalledWith(expect.objectContaining({ assigneeId: null }));
  });
});
