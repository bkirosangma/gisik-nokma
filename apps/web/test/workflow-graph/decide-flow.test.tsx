// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { DecidePlanRead } from '@gisik-nokma/domain';
import { decisionRead } from '@gisik-nokma/app-core/workflow-graph/testing';
import type { DecidePreview } from '../../src/workflow-graph/decide-actions.js';
import { fakeActions, mountView } from './support.js';

const drawn = async (c: HTMLElement, n: number) => waitFor(() => expect(c.querySelectorAll('.gn-flow-node')).toHaveLength(n));
const panel = () => within(screen.getByRole('complementary', { name: 'Selected ticket' }));
const plan = (over: Partial<DecidePlanRead> = {}): DecidePlanRead => ({ moves: [], hiddenMoves: false, started: [], blocked: null, ...over });
const preview = (over: Partial<DecidePlanRead> = {}) => vi.fn(async (): Promise<DecidePreview> => ({ ok: true, plan: plan(over) }));

/** The Decision `D` of the fixture is selected: outcome No, passes 1 and 2, three labelled branches. */
async function open(actions = fakeActions()) {
  const view = mountView(decisionRead(), { selected: 'D', actions });
  await drawn(view.container, 8);
  return view;
}

describe('29.284 the Decide control in the inspector (DC-6)', () => {
  it('29.284 one button per outgoing label in the inspector order, the chosen one pressed and marked with a check, and Clear; control: an ordinary ticket has no Decide section', async () => {
    const { update } = await open();
    const group = panel().getByRole('group', { name: 'Outcome' });
    const buttons = within(group).getAllByRole('button').map((b) => [b.textContent?.replace(/✓\s*/, '').trim(), b.getAttribute('aria-pressed')]);
    expect(buttons).toEqual([['Yes', 'false'], ['No', 'true'], ['Needs rework', 'false'], ['Clear', null]]);
    expect(within(group).getByRole('button', { name: 'No' }).textContent).toContain('✓');
    expect(within(group).getByRole('button', { name: 'Yes' }).textContent).not.toContain('✓');
    update({ selected: 'C' });
    expect(panel().queryByRole('group', { name: 'Outcome' })).toBeNull();
    expect(panel().queryByRole('heading', { name: 'Decide' })).toBeNull();
  });

  it('29.284 a choice that moves nothing else is written at once, after one preview, with the outcome the person saw as `from` handled by the actions; no dialog opens', async () => {
    const previewDecide = preview();
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide, decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('D', 'Yes', []));
    expect(previewDecide).toHaveBeenCalledWith('D', 'Yes');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('29.284 a choice that moves something opens the confirmation first and writes nothing until it is confirmed; Clear asks with a null outcome', async () => {
    const previewDecide = preview({ moves: [{ ticketId: 'B', kind: 'not-taken' }] });
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide, decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change the decision to Yes' });
    expect(within(dialog).getByText('This closes GN-163 as Not taken.')).toBeInTheDocument();
    expect(decide).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(panel().getByRole('button', { name: 'Clear' }));
    expect(previewDecide).toHaveBeenLastCalledWith('D', null);
    expect(await screen.findByRole('dialog', { name: 'Clear this decision' })).toBeInTheDocument();
    expect(decide).not.toHaveBeenCalled();
  });

  it('29.284 pressing the chosen label does nothing; a second press while the first is being checked sends nothing more; control: after the answer the buttons work again', async () => {
    let release: (value: DecidePreview) => void = () => undefined;
    const previewDecide = vi.fn(() => new Promise<DecidePreview>((resolve) => (release = resolve)));
    await open(fakeActions({ previewDecide }));
    await userEvent.click(panel().getByRole('button', { name: 'No' }));
    expect(previewDecide).not.toHaveBeenCalled();
    await userEvent.dblClick(panel().getByRole('button', { name: 'Yes' }));
    expect(previewDecide).toHaveBeenCalledTimes(1);
    expect(panel().getByRole('button', { name: 'Needs rework' })).toBeDisabled();
    release({ ok: false, message: 'The decision changed to Yes since you looked.' });
    expect(await panel().findByRole('alert')).toHaveTextContent('The decision changed to Yes since you looked.');
    expect(panel().getByRole('button', { name: 'Needs rework' })).toBeEnabled();
  });

  it('29.284 a preview that is refused and a write that is refused are each a sentence under the buttons; nothing else changes', async () => {
    const decide = vi.fn(async () => ({ ok: false as const, message: 'You can only change tickets you can edit.' }));
    const previewDecide = vi.fn().mockResolvedValueOnce({ ok: false, message: 'Needs a connection.' }).mockResolvedValue({ ok: true, plan: plan() });
    await open(fakeActions({ previewDecide, decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    expect(await panel().findByRole('alert')).toHaveTextContent('Needs a connection.');
    expect(decide).not.toHaveBeenCalled();
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(panel().getByRole('alert')).toHaveTextContent('You can only change tickets you can edit.'));
    expect(panel().getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('29.284 a draft Decision shows why the buttons are off; control: nothing is sent', async () => {
    const read = decisionRead();
    read.nodes = read.nodes.map((n) => (n.id === 'D' ? { ...n, draft: true, key: null } : n));
    const previewDecide = preview();
    const view = mountView(read, { selected: 'D', actions: fakeActions({ previewDecide }) });
    await drawn(view.container, 8);
    expect(panel().getByText('Publish the flow before choosing.')).toBeInTheDocument();
    expect(panel().getByRole('button', { name: 'Yes' })).toBeDisabled();
    await userEvent.click(panel().getByRole('button', { name: 'Yes' })); // a press on the off button, so "nothing is sent" is tested
    expect(previewDecide).not.toHaveBeenCalled();
  });
});

describe('29.285 the confirmation dialog (PS-6)', () => {
  it('29.285 it says what moves in one sentence and the steps nobody here can see without a count; Confirm writes the choice once and closes; control: a first choice is titled Choose', async () => {
    const previewDecide = preview({ moves: [{ ticketId: 'A', kind: 'reopen' }, { ticketId: 'E', kind: 'backlog' }], hiddenMoves: true });
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide, decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Needs rework' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change the decision to Needs rework' });
    expect(within(dialog).getByText('This reopens GN-161 and puts GN-166 back in Backlog.')).toBeInTheDocument();
    expect(within(dialog).getByText("Some steps you can't see will also move.")).toBeInTheDocument();
    await userEvent.dblClick(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(decide).toHaveBeenCalledTimes(1);
    expect(decide).toHaveBeenCalledWith('D', 'Needs rework', []);
  });

  it('29.285 a second press of Confirm while the write is in flight sends nothing more and shows the button busy; the dialog closes when the write answers', async () => {
    let release: (value: { ok: true }) => void = () => undefined;
    const decide = vi.fn(() => new Promise<{ ok: true }>((resolve) => (release = resolve)));
    await open(fakeActions({ previewDecide: preview({ moves: [{ ticketId: 'B', kind: 'not-taken' }] }), decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.dblClick(within(dialog).getByRole('button', { name: 'Confirm' }));
    expect(decide).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByRole('button', { name: 'Confirm' })).toHaveAttribute('aria-busy', 'true');
    release({ ok: true });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('29.285 a first choice on a Decision with no outcome is titled Choose', async () => {
    const read = decisionRead();
    read.nodes = read.nodes.map((n) => (n.id === 'D' ? { ...n, outcome: null } : n));
    const view = mountView(read, { selected: 'D', actions: fakeActions({ previewDecide: preview({ moves: [{ ticketId: 'B', kind: 'not-taken' }] }) }) });
    await drawn(view.container, 8);
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    expect(await screen.findByRole('dialog', { name: 'Choose Yes' })).toBeInTheDocument();
  });

  it('29.285 a refused write stays in the open dialog with its reason and the choice can be confirmed again; Cancel after a refusal writes nothing more', async () => {
    const refused = { ok: false, message: 'The decision changed to Yes since you looked.' };
    const decide = vi.fn().mockResolvedValueOnce(refused).mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce(refused).mockResolvedValue({ ok: true });
    await open(fakeActions({ previewDecide: preview({ moves: [{ ticketId: 'B', kind: 'not-taken' }] }), decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The decision changed to Yes since you looked.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(decide).toHaveBeenCalledTimes(2);
    // the title's second half: refused again, then Cancel closes the dialog and writes nothing more
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const again = await screen.findByRole('dialog');
    await userEvent.click(within(again).getByRole('button', { name: 'Confirm' }));
    expect(await within(again).findByRole('alert')).toHaveTextContent('The decision changed to Yes since you looked.');
    await userEvent.click(within(again).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(decide).toHaveBeenCalledTimes(3);
  });
});

describe('29.287 a started ticket on the branch being left is the person\'s choice', () => {
  const started = () => preview({ moves: [{ ticketId: 'B', kind: 'not-taken' }], started: ['C'] });

  it('29.287 the question is the spec\'s; the options are Keep going then Close as Not taken; neither is chosen for the person; focus starts on the first without choosing it; Confirm waits for an answer', async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide: started(), decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    const group = within(dialog).getByRole('group', { name: 'GN-165 is already in progress on the branch you are leaving. Close it as Not taken, or keep it going?' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.parentElement?.textContent)).toEqual(['Keep going', 'Close as Not taken']);
    expect(radios.some((r) => (r as HTMLInputElement).checked)).toBe(false);
    expect(document.activeElement).toBe(radios[0]);
    expect((radios[0] as HTMLInputElement).checked).toBe(false);
    expect(within(dialog).getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    expect(decide).not.toHaveBeenCalled();
    await userEvent.click(radios[1]!);
    expect(within(dialog).getByRole('button', { name: 'Confirm' })).toBeEnabled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('D', 'Yes', ['C']));
  });

  it('29.287 keeping it going sends no closeStarted; the two options are drawn alike: same element, same class, same attributes, neither primary nor destructive', async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide: started(), decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    const [keep, close] = within(dialog).getAllByRole('radio') as HTMLInputElement[];
    const labelKeep = keep!.parentElement!;
    const labelClose = close!.parentElement!;
    expect(labelKeep.tagName).toBe(labelClose.tagName);
    expect(labelKeep.className).toBe(labelClose.className);
    expect(`${labelKeep.className} ${labelClose.className}`).not.toMatch(/primary|danger|destructive/);
    const attrs = (el: Element) => [...el.attributes].filter((a) => a.name !== 'value').map((a) => `${a.name}=${a.value}`).sort();
    expect(attrs(keep!)).toEqual(attrs(close!));
    await userEvent.click(keep!);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('D', 'Yes', []));
  });

  it('29.287 two started tickets are two questions and Confirm needs both answers; the closes go in the order asked', async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide: preview({ started: ['C', 'E'] }), decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    const groups = within(dialog).getAllByRole('group');
    expect(groups).toHaveLength(2);
    await userEvent.click(within(groups[0]!).getByRole('radio', { name: 'Close as Not taken' }));
    expect(within(dialog).getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await userEvent.click(within(groups[1]!).getByRole('radio', { name: 'Close as Not taken' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('D', 'Yes', ['C', 'E']));
  });
});

describe('29.288 a plan the engine would refuse writes nothing', () => {
  it('29.288 the dialog names the ticket and why and offers only Close; there is no Confirm and no question; nothing is written; control: the same dialog for an allowed plan has Confirm', async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    const blockedPlan = plan({ started: ['C'], blocked: { ticketId: 'C', reason: 'child-open', sentence: 'This choice cannot be applied: child-open.' } });
    // the second preview is the same plan without the blocker: the control below
    const blocked = vi.fn().mockResolvedValueOnce({ ok: true, plan: blockedPlan }).mockResolvedValue({ ok: true, plan: { ...blockedPlan, blocked: null } });
    await open(fakeActions({ previewDecide: blocked, decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('GN-165 Brief the agency still has unfinished work under it, so it cannot be closed. Nothing was changed.');
    expect(within(dialog).queryByRole('button', { name: 'Confirm' })).toBeNull();
    expect(within(dialog).queryAllByRole('radio')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(decide).not.toHaveBeenCalled();
    // control: the same dialog for the allowed plan has Confirm and the question
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const allowed = await screen.findByRole('dialog');
    expect(within(allowed).getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    expect(within(allowed).getAllByRole('radio')).toHaveLength(2);
    expect(within(allowed).queryByRole('alert')).toBeNull();
  });

  it('29.288 a blocker the person cannot see is not named', async () => {
    await open(fakeActions({ previewDecide: preview({ blocked: { ticketId: null, reason: 'parent-finished', sentence: 'This choice cannot be applied: a step you cannot see is blocking it.' } }) }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('A step you cannot see sits under a finished parent, so it cannot be moved. Nothing was changed.');
  });
});

describe('29.285 a Decision that cannot reach its usual finished state asks where it finishes (the default Simple kanban has no To do to Done edge)', () => {
  const asks = (over: Partial<DecidePlanRead> = {}) => preview({ finish: { options: [{ id: 'dropped', name: 'Dropped' }] }, ...over });

  it('29.285 the dialog opens even when nothing else moves, asks the question with the reachable state first and recording only after it, chooses neither for the person, and Confirm waits', async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide: asks(), decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change the decision to Yes' });
    const group = within(dialog).getByRole('group', { name: 'This decision cannot move straight to its usual finished state from where it is. Where should it finish?' });
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((r) => r.parentElement?.textContent)).toEqual(['Dropped', 'Record the choice only']);
    expect(radios.some((r) => r.checked)).toBe(false);
    expect(document.activeElement).toBe(radios[0]);
    expect(within(dialog).getByRole('button', { name: 'Confirm' })).toBeDisabled();
    await userEvent.click(radios[0]!);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('D', 'Yes', [], 'dropped'));
  });

  it('29.285 recording only sends finishStateId null with no close list, drops the started questions and says nothing else will move; control: finishing keeps the started questions', async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide: asks({ moves: [{ ticketId: 'B', kind: 'not-taken' }], started: ['C'] }), decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('group')).toHaveLength(2);
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Dropped' }));
    expect(within(dialog).getByRole('button', { name: 'Confirm' })).toBeDisabled(); // the started ticket is still unanswered
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Record the choice only' }));
    expect(within(dialog).getAllByRole('group')).toHaveLength(1);
    expect(within(dialog).getByText('Only the decision is recorded. Nothing else moves until this decision is finished.')).toBeInTheDocument();
    expect(within(dialog).queryByText('This closes GN-163 as Not taken.')).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('D', 'Yes', [], null));
  });

  it('29.285 a workflow with no way to a finished state offers recording only, and nothing else', async () => {
    const decide = vi.fn(async () => ({ ok: true as const }));
    await open(fakeActions({ previewDecide: preview({ finish: { options: [] } }), decide }));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('radio').map((r) => r.parentElement?.textContent)).toEqual(['Record the choice only']);
    expect(within(dialog).getByText('This decision has no way to a finished state from where it is. The choice can still be recorded.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('D', 'Yes', [], null));
  });

  it('29.285 Cancel and Escape close the dialog and focus returns to the button that was pressed', async () => {
    await open(fakeActions({ previewDecide: preview({ moves: [{ ticketId: 'B', kind: 'not-taken' }] }) }));
    const yes = panel().getByRole('button', { name: 'Yes' });
    await userEvent.click(yes);
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(panel().getByRole('button', { name: 'Yes' })));
    await userEvent.click(panel().getByRole('button', { name: 'Yes' }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(panel().getByRole('button', { name: 'Yes' })));
  });
});
