// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decisionRead, readEdge, readNode, readOf } from '@gisik-nokma/app-core/workflow-graph/testing';
import { centreOfCard, centreOfNote, mountView, tapAt } from './support.js';

const drawn = async (c: HTMLElement, n: number) => waitFor(() => expect(c.querySelectorAll('.gn-flow-node')).toHaveLength(n));
const noteBlocks = (c: HTMLElement) => c.querySelectorAll('.gn-flow-note');

/** A has five notes (three shown, then "+2 notes"), B shares `n1` with A. */
function notedRead() {
  const five = ['n1', 'n2', 'n3', 'n4', 'n5'].map((id) => ({ id, title: `Note ${id}` }));
  return readOf([readNode('A', { notes: five }), readNode('B', { notes: [{ id: 'n1', title: 'Note n1' }] })], [readEdge('A', 'B')]);
}

beforeEach(() => window.localStorage.clear());

describe('29.273 the Show notes switch', () => {
  it('29.273 notes are drawn by default with a Notes chip and a Show notes switch; switching off removes the blocks and remembers it; control: a flow without notes has neither chip nor switch', async () => {
    const { container, unmount } = mountView(decisionRead());
    await drawn(container, 8);
    expect(noteBlocks(container)).toHaveLength(2);
    expect(within(screen.getByLabelText('Flow summary')).getByText('Notes').closest('li')).toHaveTextContent('Notes 2');
    const toggle = screen.getByRole('checkbox', { name: 'Show notes' });
    expect(toggle).toBeChecked();
    // the legend names a note while they are shown, so its absence below is the switch's doing
    expect(within(screen.getByLabelText('Legend')).getByText('Note')).toBeInTheDocument();
    await userEvent.click(toggle);
    await waitFor(() => expect(noteBlocks(container)).toHaveLength(0));
    expect(window.localStorage.getItem('gn.flow.notes')).toBe('off');
    expect(within(screen.getByLabelText('Legend')).queryByText('Note')).toBeNull();
    // the chip still counts them: the number is what the flow holds, the switch is what is drawn
    expect(within(screen.getByLabelText('Flow summary')).getByText('Notes').closest('li')).toHaveTextContent('Notes 2');
    unmount();

    // a fresh mount remembers
    const again = mountView(decisionRead());
    await drawn(again.container, 8);
    expect(noteBlocks(again.container)).toHaveLength(0);
    expect(screen.getByRole('checkbox', { name: 'Show notes' })).not.toBeChecked();
    again.unmount();

    window.localStorage.clear();
    const plain = mountView(readOf([readNode('A'), readNode('B')], [readEdge('A', 'B')]));
    await drawn(plain.container, 2);
    expect(screen.queryByRole('checkbox', { name: 'Show notes' })).toBeNull();
    expect(within(screen.getByLabelText('Flow summary')).queryByText('Notes')).toBeNull();
  });

  it('29.273 storage that throws still opens with notes shown; control: switching still works for this visit', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      const { container } = mountView(decisionRead());
      await drawn(container, 8);
      // the read went through the throwing storage (not around it)
      expect(get).toHaveBeenCalledWith('gn.flow.notes');
      expect(noteBlocks(container)).toHaveLength(2);
      await userEvent.click(screen.getByRole('checkbox', { name: 'Show notes' }));
      await waitFor(() => expect(noteBlocks(container)).toHaveLength(0));
      expect(set).toHaveBeenCalledWith('gn.flow.notes', 'off');
    } finally {
      get.mockRestore();
      set.mockRestore();
    }
  });
});

describe('29.274 selecting a note block', () => {
  it('29.274 a tap selects the note: its title, the tickets it is on and Open note; a tap on a card returns to the ticket; control: the sheet\'s selection never became a note', async () => {
    const onOpenNote = vi.fn();
    const onSelect = vi.fn();
    const { container } = mountView(decisionRead(), { onOpenNote, onSelect });
    await drawn(container, 8);
    tapAt(container, centreOfNote(container, 'n1', 'A'), 1000);
    const aside = await screen.findByRole('complementary', { name: 'Selected note' });
    expect(within(aside).getByRole('heading', { name: 'Pitch brief' })).toBeInTheDocument();
    expect(within(aside).getByRole('button', { name: 'GN-161 Design homepage' })).toBeInTheDocument();
    await userEvent.click(within(aside).getByRole('button', { name: 'Open note' }));
    expect(onOpenNote).toHaveBeenCalledWith('n1');
    expect(onSelect).not.toHaveBeenCalled();

    tapAt(container, centreOfCard(container, 'D'), 3000);
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Selected note' })).toBeNull());
    expect(onSelect).toHaveBeenCalledWith('D');
  });

  it('29.274 a note block is reached by Tab and Enter shows its inspector; control: Enter on the card behind does not, and the sheet\'s selection is untouched', async () => {
    const onSelect = vi.fn();
    const { container } = mountView(decisionRead(), { onSelect });
    await drawn(container, 8);
    const block = container.querySelector<HTMLElement>('[data-note-id="n1"][data-ticket-id="A"]')!;
    expect(block.tabIndex).toBe(0);
    block.focus();
    expect(document.activeElement).toBe(block);
    await userEvent.keyboard('{Enter}');
    const aside = await screen.findByRole('complementary', { name: 'Selected note' });
    expect(within(aside).getByRole('heading', { name: 'Pitch brief' })).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('29.274 a quick second tap on the same note opens it; two slow taps do not; control: a tap on a different note only selects', async () => {
    const onOpenNote = vi.fn();
    const { container } = mountView(decisionRead(), { onOpenNote });
    await drawn(container, 8);
    const first = centreOfNote(container, 'n1', 'A');
    tapAt(container, first, 1000);
    tapAt(container, centreOfNote(container, 'n2', 'A'), 1100);
    expect(onOpenNote).not.toHaveBeenCalled();
    tapAt(container, first, 1200);
    tapAt(container, first, 1300);
    expect(onOpenNote).toHaveBeenCalledTimes(1);
    expect(onOpenNote).toHaveBeenCalledWith('n1');
    // two taps a second apart are two selections, not an open
    const clock = vi.spyOn(Date, 'now');
    try {
      const slow = centreOfNote(container, 'n2', 'A');
      clock.mockReturnValue(10_000);
      tapAt(container, slow, 5000);
      clock.mockReturnValue(11_000);
      tapAt(container, slow, 6000);
    } finally {
      clock.mockRestore();
    }
    expect(onOpenNote).toHaveBeenCalledTimes(1);
  });

  // planner ruling 2026-10-04: T10-Q1 — "+N notes" opens the ticket's Notes (spec WG-7): the sheet's Details tab, where its Notes section is
  it('29.274 the "+2 notes" block opens its ticket\'s Notes: on the sheet\'s own ticket it goes back to Details, on another ticket it opens that ticket there; the view lists no notes; control: a plain note tap opens nothing', async () => {
    const onSelect = vi.fn();
    const onShowLinks = vi.fn();
    const onOpenTicket = vi.fn();
    const own = mountView(notedRead(), { onSelect, onShowLinks, onOpenTicket });
    await drawn(own.container, 2);
    expect(noteBlocks(own.container)).toHaveLength(5);
    // control: a plain note block selects the note in the view and goes nowhere
    tapAt(own.container, centreOfNote(own.container, 'n1', 'B'), 1000);
    await screen.findByRole('complementary', { name: 'Selected note' });
    expect(onShowLinks).not.toHaveBeenCalled();
    expect(onOpenTicket).not.toHaveBeenCalled();
    // A is the ticket the sheet is open on (`mountView` passes the read's root): its Notes are on this sheet's Details tab
    tapAt(own.container, centreOfNote(own.container, 'more', 'A'), 5000);
    expect(onShowLinks).toHaveBeenCalledTimes(1);
    // planner ruling 2026-10-04: T10-Q1 — the door is asked for A's Notes section, so the sheet scrolls to it (the end of Step 4 pins the scroll)
    expect(onShowLinks).toHaveBeenLastCalledWith({ section: 'notes', ticketId: 'A' });
    expect(onOpenTicket).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    // nothing is listed, and the note focus is dropped: back on the Graph tab the ticket's inspector is what shows
    // (the stage's tap runs outside `act`, so the state change is awaited, not read at once)
    expect(screen.queryByRole('complementary', { name: 'Selected notes' })).toBeNull();
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Selected note' })).toBeNull());
    expect(screen.getByRole('complementary', { name: 'Selected ticket' })).toBeInTheDocument();
    own.unmount();

    // the same block seen from B's sheet: Details, then A is opened there (Back is the browser's, D-W3-40)
    const other = mountView(notedRead(), { ticketId: 'B', onSelect, onShowLinks, onOpenTicket });
    await drawn(other.container, 2);
    tapAt(other.container, centreOfNote(other.container, 'more', 'A'), 9000);
    expect(onShowLinks).toHaveBeenCalledTimes(2);
    // planner ruling 2026-10-04: T10-Q1 — from B's sheet the request names A, so B's sheet does not scroll and A's does once it is drawn
    expect(onShowLinks).toHaveBeenLastCalledWith({ section: 'notes', ticketId: 'A' });
    expect(onOpenTicket).toHaveBeenCalledTimes(1);
    expect(onOpenTicket).toHaveBeenCalledWith('A');
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('29.275 a note that goes away takes its inspector with it', () => {
  it('29.275 switching notes off, or a new read without the note, shows the ticket\'s inspector again; control: a read that still has the note keeps it', async () => {
    const { container, update } = mountView(decisionRead());
    await drawn(container, 8);
    tapAt(container, centreOfNote(container, 'n1', 'A'), 1000);
    await screen.findByRole('complementary', { name: 'Selected note' });
    update({ read: { ...decisionRead(), draftCount: 0 } });
    await drawn(container, 8);
    expect(screen.getByRole('complementary', { name: 'Selected note' })).toBeInTheDocument();
    const without = decisionRead();
    update({ read: { ...without, nodes: without.nodes.map((n) => (n.id === 'A' ? { ...n, notes: [{ id: 'n2', title: 'Client call' }] } : n)) } });
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Selected note' })).toBeNull());
    expect(screen.getByRole('complementary', { name: 'Selected ticket' })).toBeInTheDocument();

    tapAt(container, centreOfNote(container, 'n2', 'A'), 5000);
    await screen.findByRole('complementary', { name: 'Selected note' });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show notes' }));
    await waitFor(() => expect(screen.queryByRole('complementary', { name: 'Selected note' })).toBeNull());
    expect(screen.getByRole('complementary', { name: 'Selected ticket' })).toBeInTheDocument();
  });
});
