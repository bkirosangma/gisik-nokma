// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { decisionRead, readEdge, readNode, readOf } from '@gisik-nokma/app-core/workflow-graph/testing';
import { fakeActions, fakeDeps, mountView } from './support.js';

const drawn = async (c: HTMLElement, n: number) => waitFor(() => expect(c.querySelectorAll('.gn-flow-node')).toHaveLength(n));
const panel = () => within(screen.getByRole('complementary', { name: 'Selected ticket' }));

describe('29.265 the inspector shows the selected ticket and what leads to and from it', () => {
  it('29.265 it opens on the ticket the sheet is open on: key, title, state, assignee, the sentence, the switch with its helper, Comes after, Leads to with label pills, Automatic moves, Open ticket', async () => {
    const onOpenTicket = vi.fn();
    const read = decisionRead();
    read.autoMoves = [{ ticketId: 'E', at: '2026-10-02T12:34:00Z', kind: 'led-to', becauseTicketId: 'C', pass: null, outcome: null }];
    read.nodes = read.nodes.map((n) => (n.id === 'C' ? { ...n, dueDate: '2026-10-02' } : n));
    const { container } = mountView(read, { onOpenTicket });
    await drawn(container, 8);
    const p = panel();
    expect(p.getByText('GN-165')).toBeInTheDocument();
    expect(p.getByRole('heading', { name: 'Brief the agency' })).toBeInTheDocument();
    expect(within(p.getByLabelText('Facts')).getByText('In progress')).toBeInTheDocument();
    expect(within(p.getByLabelText('Facts')).getByText('Ama Rangsa')).toBeInTheDocument();
    expect(within(p.getByLabelText('Facts')).getByText('Due 2 Oct')).toBeInTheDocument();
    expect(p.getByText('Currently In progress.')).toBeInTheDocument();
    // C has one source (D, "No") so the switch is drawn, off, with the spec's helper
    expect(p.getByRole('checkbox', { name: 'Wait for all incoming' })).not.toBeChecked();
    expect(p.getByText('Off: it moves as soon as any ticket that leads here is done. On: it waits for all of them.')).toBeInTheDocument();
    expect(within(p.getByLabelText('Comes after')).getByText('GN-162')).toBeInTheDocument();
    expect(within(p.getByLabelText('Leads to')).getByText('GN-166')).toBeInTheDocument();
    expect(within(p.getByLabelText('Automatic moves in this flow')).getByText('GN-166 Moved to To do automatically, because GN-165 was closed, 2 Oct 18:04')).toBeInTheDocument();
    await userEvent.click(p.getByRole('button', { name: 'Open ticket' }));
    expect(onOpenTicket).toHaveBeenCalledWith('C');
  });

  it('29.265 selecting another ticket (from the sheet, the list or a link row) changes the panel; a Decision names its type and its labelled branches, loop last; control: no Rework estimate on the ordinary ticket, one on a loop member', async () => {
    const onSelect = vi.fn();
    const { container, update } = mountView(decisionRead(), { onSelect });
    await drawn(container, 8);
    expect(panel().queryByLabelText('Rework estimate')).toBeNull();
    update({ selected: 'D' });
    const p = panel();
    expect(p.getByText('Decision')).toBeInTheDocument();
    const rows = within(p.getByLabelText('Leads to')).getAllByRole('listitem').map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(rows[0]).toMatch(/^YesGN-163 Build the page in-house/);
    expect(rows[1]).toMatch(/^NoGN-165 Brief the agency/);
    expect(rows[2]).toMatch(/^Needs rework \(loop\)GN-161 Design homepage/);
    expect(p.getByLabelText('Rework estimate')).toBeInTheDocument();
    await userEvent.click(within(p.getByLabelText('Leads to')).getByRole('button', { name: /GN-165 Brief the agency/ }));
    expect(onSelect).toHaveBeenCalledWith('C');
    // a start ticket has nothing leading to it: no switch; the ticket in round 2 has the Rework estimate
    update({ selected: 'S' });
    expect(panel().queryByRole('checkbox', { name: 'Wait for all incoming' })).toBeNull();
    update({ selected: 'E' });
    expect(panel().getByRole('checkbox', { name: 'Wait for all incoming' })).toBeChecked();
    expect(panel().getByLabelText('Rework estimate (days)')).toBeInTheDocument();
  });

  it('29.265 it sits at the right on a wide sheet and under the canvas as a card on a phone; a selection that left the flow falls back to the sheet\'s own ticket', async () => {
    const wide = mountView(decisionRead(), {}, fakeDeps(1000));
    await drawn(wide.container, 8);
    expect(panel().getByText('GN-165')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Selected ticket' })).toHaveAttribute('data-placement', 'side');
    // move off the sheet's ticket first, so the fallback is a visible change back
    wide.update({ selected: 'D' });
    expect(panel().getByText('GN-162')).toBeInTheDocument();
    wide.update({ selected: 'gone' });
    expect(panel().getByText('GN-165')).toBeInTheDocument();
    wide.unmount();
    const narrow = mountView(decisionRead(), {}, fakeDeps(500));
    await drawn(narrow.container, 8);
    expect(screen.getByRole('complementary', { name: 'Selected ticket' })).toHaveAttribute('data-placement', 'card');
  });
});

describe('29.266 the inspector writes, and says why when a write is refused', () => {
  it('29.266 the switch writes the next value at once and puts it back with the reason when refused; control: an accepted write keeps it', async () => {
    const refuse = vi.fn(async () => ({ ok: false as const, message: 'You can only change tickets you can edit.' }));
    const { container } = mountView(decisionRead(), { selected: 'E', actions: fakeActions({ setWaitForAll: refuse }) });
    await drawn(container, 8);
    const box = panel().getByRole('checkbox', { name: 'Wait for all incoming' });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(refuse).toHaveBeenCalledWith('E', false);
    expect(await panel().findByRole('alert')).toHaveTextContent('You can only change tickets you can edit.');
    expect(panel().getByRole('checkbox', { name: 'Wait for all incoming' })).toBeChecked();
    // accepted: the control shows the new value without waiting for the read
    const ok = fakeActions();
    const second = mountView(decisionRead(), { selected: 'E', actions: ok });
    await drawn(second.container, 8);
    const mine = within(second.container);
    await userEvent.click(mine.getByRole('checkbox', { name: 'Wait for all incoming' }));
    expect(ok.setWaitForAll).toHaveBeenCalledWith('E', false);
    expect(mine.getByRole('checkbox', { name: 'Wait for all incoming' })).not.toBeChecked();
    expect(mine.queryByRole('alert')).toBeNull();
    expect(refuse).toHaveBeenCalledTimes(1);
  });

  it('29.266 renaming a branch: a valid name relabels, a blank or repeated name on a Decision is refused before anything is sent; control: a non-Decision link may have no label', async () => {
    const actions = fakeActions();
    const { container } = mountView(decisionRead(), { selected: 'D', actions });
    await drawn(container, 8);
    const leads = () => within(panel().getByLabelText('Leads to'));
    await userEvent.click(leads().getByRole('button', { name: 'Rename the link to GN-163' }));
    const field = leads().getByLabelText('Branch name');
    await userEvent.clear(field);
    await userEvent.click(leads().getByRole('button', { name: 'Save' }));
    expect(leads().getByRole('alert')).toHaveTextContent('Give this branch a name, such as Yes or No.');
    await userEvent.type(field, ' no ');
    await userEvent.click(leads().getByRole('button', { name: 'Save' }));
    expect(leads().getByRole('alert')).toHaveTextContent('Another branch of this decision already has that name.');
    expect(actions.relabel).not.toHaveBeenCalled();
    await userEvent.clear(field);
    await userEvent.type(field, 'Approved');
    await userEvent.click(leads().getByRole('button', { name: 'Save' }));
    expect(actions.relabel).toHaveBeenCalledWith('D>B', 'Approved');
    await waitFor(() => expect(leads().queryByLabelText('Branch name')).toBeNull());
    // an ordinary ticket's link may be unlabelled: blank saves as null
    const plain = mountView(readOf([readNode('P'), readNode('Q')], [readEdge('P', 'Q', 'later')]), { selected: 'P', actions });
    await drawn(plain.container, 2);
    const box = within(within(plain.container).getByLabelText('Leads to'));
    await userEvent.click(box.getByRole('button', { name: /^Rename the link to/ }));
    await userEvent.clear(box.getByLabelText('Branch name'));
    await userEvent.click(box.getByRole('button', { name: 'Save' }));
    expect(actions.relabel).toHaveBeenLastCalledWith('P>Q', null);
  });

  it('29.266 removing a link shows a message with Undo that puts it back; a refusal shows its reason and no Undo', async () => {
    const undo = vi.fn(async () => ({ ok: true as const }));
    const removeLink = vi.fn(async () => ({ ok: true as const, undo }));
    const { container } = mountView(decisionRead(), { selected: 'D', actions: fakeActions({ removeLink }) });
    await drawn(container, 8);
    await userEvent.click(within(panel().getByLabelText('Leads to')).getByRole('button', { name: 'Remove the link to GN-163' }));
    expect(removeLink).toHaveBeenCalledWith('D>B');
    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent('Removed the link to GN-163.');
    await userEvent.click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    // refused
    const refused = fakeActions({ removeLink: vi.fn(async () => ({ ok: false as const, message: 'That link is no longer in this flow.' })) });
    const second = mountView(decisionRead(), { selected: 'D', actions: refused });
    await drawn(second.container, 8);
    const rows = within(second.container.querySelector('.gn-wf-inspector')! as HTMLElement);
    await userEvent.click(rows.getByRole('button', { name: 'Remove the link to GN-165' }));
    expect(await rows.findByRole('alert')).toHaveTextContent('That link is no longer in this flow.');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('29.266 the rework estimate saves whole days 1 to 365 on Enter or blur, refuses 0, 366 and fractions with a sentence; control: an unchanged value writes nothing', async () => {
    const actions = fakeActions();
    const read = decisionRead();
    read.nodes = read.nodes.map((n) => (n.id === 'E' ? { ...n, reworkEstimate: 2 } : n));
    const { container } = mountView(read, { selected: 'E', actions });
    await drawn(container, 8);
    const field = panel().getByLabelText('Rework estimate (days)');
    expect(field).toHaveValue('2');
    await userEvent.clear(field);
    await userEvent.type(field, '366{Enter}');
    expect(panel().getByText('Use a number of days from 1 to 365.')).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, '0{Enter}');
    expect(panel().getByText('Use a number of days from 1 to 365.')).toBeInTheDocument();
    expect(actions.setReworkEstimate).not.toHaveBeenCalled();
    await userEvent.clear(field);
    await userEvent.type(field, '2.5{Enter}');
    expect(panel().getByText('Use a whole number of days.')).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, '3{Enter}');
    expect(actions.setReworkEstimate).toHaveBeenCalledWith('E', 3);
    expect(panel().queryByText('Use a whole number of days.')).toBeNull();
    await userEvent.clear(field);
    await userEvent.tab();
    expect(actions.setReworkEstimate).toHaveBeenLastCalledWith('E', null);
  });

  it('29.266 an unchanged estimate writes nothing; Enter then blur files ONE claim; a refused estimate puts the field back', async () => {
    const setReworkEstimate = vi.fn(async () => ({ ok: true as const }));
    const read = decisionRead();
    read.nodes = read.nodes.map((n) => (n.id === 'E' ? { ...n, reworkEstimate: 2 } : n));
    const first = mountView(read, { selected: 'E', actions: fakeActions({ setReworkEstimate }) });
    await drawn(first.container, 8);
    const field = panel().getByLabelText('Rework estimate (days)');
    await userEvent.click(field);
    await userEvent.tab();
    expect(setReworkEstimate).not.toHaveBeenCalled();
    await userEvent.click(field);
    await userEvent.clear(field);
    await userEvent.type(field, '4{Enter}');
    await userEvent.tab();
    expect(setReworkEstimate).toHaveBeenCalledTimes(1);
    expect(setReworkEstimate).toHaveBeenCalledWith('E', 4);
    first.unmount();
    // refused: the text returns to the read's value
    const refuse = vi.fn(async () => ({ ok: false as const, message: 'You cannot edit this ticket.' }));
    const second = mountView(read, { selected: 'E', actions: fakeActions({ setReworkEstimate: refuse }) });
    await drawn(second.container, 8);
    const box = within(second.container).getByLabelText('Rework estimate (days)');
    await userEvent.clear(box);
    await userEvent.type(box, '9{Enter}');
    await waitFor(() => expect(box).toHaveValue('2'));
  });

  it('29.266 saving a branch name that did not change sends nothing', async () => {
    const actions = fakeActions();
    const { container } = mountView(decisionRead(), { selected: 'D', actions });
    await drawn(container, 8);
    const leads = () => within(panel().getByLabelText('Leads to'));
    await userEvent.click(leads().getByRole('button', { name: 'Rename the link to GN-163' }));
    await userEvent.click(leads().getByRole('button', { name: 'Save' }));
    expect(actions.relabel).not.toHaveBeenCalled();
    await waitFor(() => expect(leads().queryByLabelText('Branch name')).toBeNull());
  });
});
