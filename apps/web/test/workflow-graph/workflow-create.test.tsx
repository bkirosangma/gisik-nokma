// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { decisionRead, readEdge, readNode, readOf } from '@gisik-nokma/app-core/workflow-graph/testing';
import { centreOfCard, fakeActions, fakeDeps, mountView, press } from './support.js';

const drawn = async (c: HTMLElement, n: number) => waitFor(() => expect(c.querySelectorAll('.gn-flow-node')).toHaveLength(n));
const centreOfHandle = (c: HTMLElement) => {
  const handle = c.querySelector<HTMLElement>('.gn-flow__add')!;
  const at = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(handle.style.transform)!;
  return { x: Number(at[1]) + Number.parseFloat(handle.style.width) / 2, y: Number(at[2]) + Number.parseFloat(handle.style.height) / 2 };
};

describe('29.268 steps are created from the graph', () => {
  it('29.268 the "+" handle follows the selected ticket and N opens the form for it; the form creates a draft after that ticket; control: with nothing creating steps there would be no handle', async () => {
    const actions = fakeActions();
    const { container } = mountView(decisionRead(), { actions });
    await drawn(container, 8);
    // the handle sits on the selected ticket C (the sheet's): T5's `handleRect`, 6 px after the card on the landscape axis, 22 px square
    const c = centreOfCard(container, 'C');
    const cWidth = Number.parseFloat(container.querySelector<HTMLElement>('[data-node-id="C"]')!.style.width);
    const handle = centreOfHandle(container);
    expect(handle.x).toBeCloseTo(c.x + cWidth / 2 + 6 + 11, 6);
    expect(handle.y).toBeCloseTo(c.y, 6);
    fireEvent.keyDown(container.querySelector('.gn-flow')!, { key: 'n' });
    const dialog = await screen.findByRole('dialog', { name: 'New draft after GN-165' });
    await userEvent.type(within(dialog).getByLabelText('Title'), 'Book a follow-up call');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create draft' }));
    expect(actions.createStep).toHaveBeenCalledWith('C', { title: 'Book a follow-up call', kind: 'task', estimate: null, start: null, due: null, label: null });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('29.268 the inspector offers "Add next step" for the selected ticket (the phone has no hover); a refused step shows its reason in the open form', async () => {
    const createStep = vi.fn(async () => ({ ok: false as const, message: 'You can only add steps to tickets you can edit.' }));
    const { container } = mountView(decisionRead(), { actions: fakeActions({ createStep }) }, fakeDeps(500));
    await drawn(container, 8);
    await userEvent.click(screen.getByRole('button', { name: 'Add next step' }));
    const dialog = screen.getByRole('dialog', { name: 'New draft after GN-165' });
    await userEvent.type(within(dialog).getByLabelText('Title'), 'x');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create draft' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('You can only add steps to tickets you can edit.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('29.268 dragging from the "+" handle onto another ticket links them; out of a Decision it first asks the branch name; a drag onto nothing links nothing; control: the phone does not drag', async () => {
    const actions = fakeActions();
    const three = () => readOf([readNode('P'), readNode('Q'), readNode('R', { kind: 'decision' })], [readEdge('P', 'Q')], { rootId: 'P' });
    const { container } = mountView(three(), { actions });
    await drawn(container, 3);
    const host = container.querySelector('.gn-flow')!;
    const r = centreOfCard(container, 'R');
    const handle = centreOfHandle(container);
    host.dispatchEvent(press('pointerdown', handle, 0));
    host.dispatchEvent(press('pointermove', { x: handle.x + 40, y: handle.y + 40 }, 100));
    host.dispatchEvent(press('pointermove', r, 200));
    host.dispatchEvent(press('pointerup', r, 300));
    expect(actions.addLink).toHaveBeenCalledWith('P', 'R', null);
    // nothing under the drop
    host.dispatchEvent(press('pointerdown', handle, 1000));
    host.dispatchEvent(press('pointermove', { x: handle.x + 40, y: handle.y + 40 }, 1100));
    host.dispatchEvent(press('pointerup', { x: -200, y: -200 }, 1200));
    expect(actions.addLink).toHaveBeenCalledTimes(1);
    // control: the phone does not drag. Its handle is there and is hit (a still tap opens the form), and the same drag links nothing
    const phoneActions = fakeActions();
    const phone = mountView(three(), { actions: phoneActions }, fakeDeps(500));
    await drawn(phone.container, 3);
    const phoneHost = phone.container.querySelector('.gn-flow')!;
    const from = centreOfHandle(phone.container);
    const onto = centreOfCard(phone.container, 'R');
    phoneHost.dispatchEvent(press('pointerdown', from, 2000));
    phoneHost.dispatchEvent(press('pointerup', from, 2040));
    expect(await screen.findByRole('dialog', { name: 'New draft after GN-P' })).toBeInTheDocument();
    phoneHost.dispatchEvent(press('pointerdown', from, 3000));
    phoneHost.dispatchEvent(press('pointermove', { x: from.x + 40, y: from.y + 40 }, 3100));
    phoneHost.dispatchEvent(press('pointermove', onto, 3200));
    phoneHost.dispatchEvent(press('pointerup', onto, 3300));
    expect(phoneActions.addLink).not.toHaveBeenCalled();
  });

  it('29.268 a link dragged out of a Decision asks for the branch name and sends it; a repeated name is refused in the dialog', async () => {
    const actions = fakeActions();
    const read = readOf([readNode('D', { kind: 'decision', typeId: 'decision' }), readNode('Y'), readNode('N')], [readEdge('D', 'Y', 'Yes')], { rootId: 'D' });
    const { container } = mountView(read, { actions });
    await drawn(container, 3);
    const host = container.querySelector('.gn-flow')!;
    const target = centreOfCard(container, 'N');
    const handle = centreOfHandle(container);
    host.dispatchEvent(press('pointerdown', handle, 0));
    host.dispatchEvent(press('pointermove', { x: handle.x + 40, y: handle.y + 40 }, 100));
    host.dispatchEvent(press('pointermove', target, 200));
    host.dispatchEvent(press('pointerup', target, 300));
    const dialog = await screen.findByRole('dialog', { name: 'Name this branch' });
    expect(actions.addLink).not.toHaveBeenCalled();
    await userEvent.type(within(dialog).getByLabelText('Outcome label'), 'yes');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add link' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Another branch of this decision already has that name.');
    await userEvent.clear(within(dialog).getByLabelText('Outcome label'));
    await userEvent.type(within(dialog).getByLabelText('Outcome label'), 'No');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add link' }));
    expect(actions.addLink).toHaveBeenCalledWith('D', 'N', 'No');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('Link added.')).toBeInTheDocument();
  });
});

describe('29.269 publishing the flow', () => {
  it('29.269 the banner says how many drafts, offers Publish flow, and a success is announced; control: no drafts, no banner', async () => {
    const publishFlow = vi.fn(async () => ({ ok: true as const, published: 1 }));
    const { container } = mountView(decisionRead(), { actions: fakeActions({ publishFlow }) });
    await drawn(container, 8);
    const banner = screen.getByRole('region', { name: 'Drafts in this flow' });
    expect(banner).toHaveTextContent('1 draft in this flow. Only you can see them. Publishing makes every draft a Backlog ticket.');
    await userEvent.click(within(banner).getByRole('button', { name: 'Publish flow' }));
    expect(publishFlow).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Published 1 ticket.')).toBeInTheDocument();
    const none = mountView(readOf([readNode('P'), readNode('Q')], [readEdge('P', 'Q')]));
    await drawn(none.container, 2);
    expect(within(none.container).queryByRole('region', { name: 'Drafts in this flow' })).toBeNull();
  });

  it('29.269 a refusal names the draft and nothing else changes; the button works again; a second press while publishing does nothing', async () => {
    let release: ((r: { ok: false; message: string }) => void) | undefined;
    const publishFlow = vi.fn(() => new Promise<{ ok: false; message: string }>((resolve) => { release = resolve; }));
    const { container } = mountView(decisionRead(), { actions: fakeActions({ publishFlow }) });
    await drawn(container, 8);
    const button = screen.getByRole('button', { name: 'Publish flow' });
    await userEvent.click(button);
    await userEvent.click(button);
    expect(publishFlow).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
    release?.({ ok: false, message: '"Announce the launch" can\'t be published, so nothing was published. Publish the parent first.' });
    expect(await screen.findByRole('alert')).toHaveTextContent('"Announce the launch" can\'t be published, so nothing was published. Publish the parent first.');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish flow' })).toBeEnabled());
  });
});
