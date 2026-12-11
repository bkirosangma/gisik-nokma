// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { decisionRead, readEdge, readNode, readOf } from '@gisik-nokma/app-core/workflow-graph/testing';
import { centreOfCard, fakeDeps, mountView, press } from './support.js';

const cards = (c: HTMLElement) => c.querySelectorAll('.gn-flow-node');
const drawn = async (c: HTMLElement, n: number) => waitFor(() => expect(cards(c)).toHaveLength(n));

describe('29.262 the Workflow view draws a flow and says it in words', () => {
  it('29.262 header counts, the legend of THIS flow, the ticket count, the canvas as a labelled image and the list in flow order', async () => {
    const { container } = mountView(decisionRead());
    await drawn(container, 8);
    const summary = screen.getByLabelText('Flow summary');
    expect(within(summary).getByText('Leads to').closest('li')).toHaveTextContent('Leads to 9');
    expect(within(summary).getByText('Blocks').closest('li')).toHaveTextContent('Blocks 1');
    expect(screen.getByText('8 tickets in this flow')).toBeInTheDocument();
    const legend = within(screen.getByLabelText('Legend'));
    for (const word of ['Waits for all incoming', 'Draft', 'Not taken', 'Loop, times taken', 'Done', 'In progress', 'To do']) expect(legend.getByText(word)).toBeInTheDocument();
    expect(legend.queryByText('Note')).toBeNull();
    expect(screen.getByRole('img', { name: 'Flow of 8 tickets with 9 links. The list below gives the same flow in order.' })).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'This flow, in order' });
    const rows = within(list).getAllByRole('button').map((b) => b.textContent);
    expect(rows).toHaveLength(8);
    expect(rows[3]).toBe('GN-163 Build the page in-house, after GN-162 (Yes)');
    expect(rows[7]).toBe('Draft Announce the launch, after GN-168');
    // the blocks edge to a hidden ticket is neither drawn nor counted, the real one is drawn
    expect(container.querySelectorAll('path.gn-flow-edge--blocks')).toHaveLength(1);
    // control: a read with no blocks link has no Blocks chip
    const plain = mountView(readOf([readNode('P'), readNode('Q')], [readEdge('P', 'Q')]));
    await drawn(plain.container, 2);
    expect(within(plain.container).queryByText('Blocks')).toBeNull();
  });

  it('29.262 every card names its status in words and a Not-taken ticket wears the chip in its place; a draft says Draft; the ticket the sheet is open on wears the ring', async () => {
    const { container } = mountView(decisionRead());
    await drawn(container, 8);
    const word = (id: string) => container.querySelector(`[data-node-id="${id}"] .gn-flow-node__status`)?.textContent;
    expect(word('A')).toBe('Done');
    expect(word('C')).toBe('In progress');
    expect(word('E')).toBe('To do');
    expect(word('B')).toBe('Not taken (pass 2)');
    expect(container.querySelector('[data-node-id="G"] .gn-flow-node__key')?.textContent).toBe('Draft');
    expect(container.querySelector('[data-node-id="E"] .gn-flow-node__key')?.textContent).toBe('GN-166 ↺2');
    expect([...cards(container)].filter((c) => c.getAttribute('aria-current') === 'true').map((c) => c.getAttribute('data-node-id'))).toEqual(['C']);
  });

  it('29.262 a tap on a card selects it, a quick second tap opens it, a tap on the empty canvas goes back to the sheet\'s own ticket; control: a long press selects nothing', async () => {
    const onSelect = vi.fn();
    const onOpenTicket = vi.fn();
    const { container } = mountView(decisionRead(), { onSelect, onOpenTicket });
    await drawn(container, 8);
    const host = container.querySelector('.gn-flow')!;
    const at = centreOfCard(container, 'A');
    host.dispatchEvent(press('pointerdown', at, 0));
    host.dispatchEvent(press('pointerup', at, 700));
    expect(onSelect).not.toHaveBeenCalled();
    host.dispatchEvent(press('pointerdown', at, 1000));
    host.dispatchEvent(press('pointerup', at, 1050));
    expect(onSelect).toHaveBeenLastCalledWith('A');
    host.dispatchEvent(press('pointerdown', at, 1100));
    host.dispatchEvent(press('pointerup', at, 1150));
    expect(onOpenTicket).toHaveBeenCalledWith('A');
    host.dispatchEvent(press('pointerdown', { x: -80, y: -80 }, 2000));
    host.dispatchEvent(press('pointerup', { x: -80, y: -80 }, 2040));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it('29.262 the list selects on the first press and the canvas centres it, opens on a second press or a double click; the selection the sheet holds is shown in the list and on the canvas; control: a selection that is not in this flow shows the sheet\'s own ticket', async () => {
    const onSelect = vi.fn();
    const onOpenTicket = vi.fn();
    const { container, deps, update } = mountView(decisionRead(), { onSelect, onOpenTicket });
    await drawn(container, 8);
    const list = within(screen.getByRole('region', { name: 'This flow, in order' }));
    const fitted = deps.cam.camera.mock.calls.length; // the first draw already fitted the camera
    await userEvent.click(list.getByRole('button', { name: /^GN-162/ }));
    expect(onSelect).toHaveBeenCalledWith('D');
    expect(deps.cam.camera.mock.calls.length).toBeGreaterThan(fitted);
    update({ selected: 'D' });
    expect(list.getByRole('button', { name: /^GN-162/ })).toHaveAttribute('aria-current', 'true');
    expect(container.querySelector('[data-node-id="D"]')).toHaveAttribute('aria-current', 'true');
    expect(container.querySelector('[data-node-id="C"]')).not.toHaveAttribute('aria-current');
    await userEvent.click(list.getByRole('button', { name: /^GN-162/ }));
    expect(onOpenTicket).toHaveBeenCalledWith('D');
    await userEvent.dblClick(list.getByRole('button', { name: /^GN-160/ }));
    expect(onOpenTicket).toHaveBeenCalledWith('S');
    update({ selected: 'not-in-this-flow' });
    expect(container.querySelector('[data-node-id="C"]')).toHaveAttribute('aria-current', 'true');
  });

  it('29.262 a ticket in no flow draws itself with Start and End and says so; control: a flow of two does not', async () => {
    const { container } = mountView(readOf([readNode('Z', { title: 'Lonely' })], []));
    await drawn(container, 1);
    expect(screen.getByText("This ticket isn't in a flow yet. Add what comes next.")).toBeInTheDocument();
    expect([...container.querySelectorAll('.gn-flow-pill')].map((p) => p.textContent).sort()).toEqual(['End', 'Start']);
    expect(screen.getByText('1 ticket in this flow')).toBeInTheDocument();
    expect(container.querySelector('.gn-flow__add')).toBeNull();
    const two = mountView(readOf([readNode('P'), readNode('Q')], [readEdge('P', 'Q')]));
    await drawn(two.container, 2);
    expect(within(two.container).queryByText("This ticket isn't in a flow yet. Add what comes next.")).toBeNull();
  });

  it('29.262 loading, a failed read with a retry, and a truncated flow with its way out; control: none of them shows on a good read', async () => {
    const onRetry = vi.fn();
    const first = mountView(null, { onRetry });
    expect(screen.getByLabelText('Loading the flow')).toHaveAttribute('aria-busy', 'true');
    first.unmount();
    const failed = mountView(null, { error: 'needs a connection', onRetry });
    expect(screen.getByRole('alert')).toHaveTextContent('The flow could not be loaded. needs a connection');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    failed.unmount();
    const onShowLinks = vi.fn();
    const big = { ...decisionRead(), truncated: true, reached: 412 };
    const cut = mountView(big, { onShowLinks });
    await drawn(cut.container, 8);
    expect(screen.getByRole('status')).toHaveTextContent('Showing 8 of the first 412 reached.');
    await userEvent.click(screen.getByRole('button', { name: "Open this ticket's neighbours only" }));
    expect(onShowLinks).toHaveBeenCalled();
    cut.unmount();
    const good = mountView(decisionRead());
    await drawn(good.container, 8);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByLabelText('Loading the flow')).toBeNull();
  });

  it('29.262 narrower than 40rem the graph is portrait with phone-width blocks and no link drag; 40rem and over is landscape; control: the same read in a wide container has 140 px cards', async () => {
    const narrow = mountView(decisionRead(), {}, fakeDeps(500));
    await drawn(narrow.container, 8);
    expect(narrow.container.querySelector('.gn-wf')).toHaveAttribute('data-orientation', 'portrait');
    expect(narrow.container.querySelector<HTMLElement>('[data-node-id="A"]')!.style.width).toBe('156px');
    narrow.unmount();
    const wide = mountView(decisionRead(), {}, fakeDeps(1000));
    await drawn(wide.container, 8);
    expect(wide.container.querySelector('.gn-wf')).toHaveAttribute('data-orientation', 'landscape');
    expect(wide.container.querySelector<HTMLElement>('[data-node-id="A"]')!.style.width).toBe('140px');
  });

  it('29.262 a new read of the same flow: a new leaf appears without moving anything, a changed card is ringed for a moment and shows its new word; a read of ANOTHER flow is drawn fresh', async () => {
    const before = decisionRead();
    const { container, update, deps } = mountView(before);
    await drawn(container, 8);
    const home = (id: string) => container.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!.style.transform;
    const placed = Object.fromEntries(before.nodes.map((n) => [n.id, home(n.id)]));
    const fits = deps.cam.camera.mock.calls.length;
    const leaf = readNode('H', { title: 'Follow up' });
    const next = {
      ...before,
      nodes: [...before.nodes.map((n) => (n.id === 'C' ? { ...n, state: { id: 'done', name: 'Done', category: 'terminal' as const } } : n)), leaf],
      edges: [...before.edges, readEdge('G', 'H')],
      order: [...before.order, 'H'],
      end: ['H'],
    };
    update({ read: next });
    await drawn(container, 9);
    for (const [id, transform] of Object.entries(placed)) expect(home(id), id).toBe(transform);
    expect(container.querySelector('[data-node-id="C"] .gn-flow-node__status')?.textContent).toBe('Done');
    expect(container.querySelector('[data-node-id="C"]')).toHaveClass('gn-flow-node--flash');
    expect(container.querySelector('[data-node-id="H"]')).toHaveClass('gn-flow__enter');
    expect(deps.cam.camera.mock.calls.length).toBe(fits); // the camera was not refitted under the reader
    // another flow: drawn fresh and fitted
    const other = readOf([readNode('X1'), readNode('X2')], [readEdge('X1', 'X2')]);
    update({ read: other });
    await drawn(container, 2);
    expect(deps.cam.camera.mock.calls.length).toBeGreaterThan(fits);
  });

  it('29.262 a layout that finishes AFTER a newer read was asked for is dropped: the screen ends on the newest read; control: released in order, the same two reads end the same way', async () => {
    const pending: Array<() => void> = [];
    const deps = fakeDeps();
    const inner = deps.engine;
    deps.engine = { layout: (graph) => new Promise((resolve) => pending.push(() => void inner.layout(graph).then(resolve))), terminate: () => undefined };
    const older = readOf([readNode('P'), readNode('Q')], [readEdge('P', 'Q')]);
    const newer = readOf([readNode('P'), readNode('Q'), readNode('R')], [readEdge('P', 'Q'), readEdge('Q', 'R')]);
    const { container, update } = mountView(older, {}, deps);
    await waitFor(() => expect(pending).toHaveLength(1));
    update({ read: newer });
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1]!();
    await drawn(container, 3);
    pending[0]!();
    await act(async () => new Promise((done) => setTimeout(done, 60)));
    expect(cards(container)).toHaveLength(3);
    // control: released in order
    const queue: Array<() => void> = [];
    const second = fakeDeps();
    const real = second.engine;
    second.engine = { layout: (graph) => new Promise((resolve) => queue.push(() => void real.layout(graph).then(resolve))), terminate: () => undefined };
    const again = mountView(older, {}, second);
    await waitFor(() => expect(queue).toHaveLength(1));
    again.update({ read: newer });
    await waitFor(() => expect(queue).toHaveLength(2));
    queue[0]!();
    queue[1]!();
    await waitFor(() => expect(again.container.querySelectorAll('.gn-flow-node')).toHaveLength(3));
  });

  it('29.262 the "+" handle is not drawn: nothing creates steps yet, and an untouched card shows none; control: the blocks edge to a hidden ticket draws nothing', async () => {
    const { container } = mountView(decisionRead());
    await drawn(container, 8);
    expect(container.querySelector('.gn-flow__add')).toBeNull();
    expect(container.querySelectorAll('path[data-edge-id="N~C"]')).toHaveLength(0);
    // control: the same selector finds the real blocks edge, so the empty answer above is the hole being dropped
    expect(container.querySelectorAll('path[data-edge-id="C~F"]')).toHaveLength(1);
    await act(async () => undefined);
    fireEvent.pointerMove(container.querySelector('.gn-flow')!);
    expect(container.querySelector('.gn-flow__add')).toBeNull();
  });
});
