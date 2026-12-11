// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { noteInspectorOf, parseShowNotes, showNotesValue } from '../../src/workflow-graph/notes-model.js';
import { flowSummary, legendOf, sceneInputOf } from '../../src/workflow-graph/flow-model.js';
import { listRows } from '../../src/workflow-graph/flow-sentences.js';
import { decisionRead, readEdge, readNode, readOf } from '../../src/workflow-graph/testing.js';

/** A > B, A has five notes (so the stage shows three and "+2 notes"); B shares the note `n1` with A. */
function notedRead() {
  const five = ['n1', 'n2', 'n3', 'n4', 'n5'].map((id) => ({ id, title: `Note ${id}` }));
  return readOf([readNode('A', { notes: five }), readNode('B', { notes: [{ id: 'n1', title: 'Note n1' }] })], [readEdge('A', 'B')]);
}

describe('the Show notes switch (spec WG-6, D-W3-12)', () => {
  it('29.273 it is on unless the person turned it off; a stale or missing value is on; it round-trips', () => {
    expect(parseShowNotes(null)).toBe(true);
    expect(parseShowNotes('on')).toBe(true);
    expect(parseShowNotes('maybe')).toBe(true);
    expect(parseShowNotes('off')).toBe(false);
    expect(parseShowNotes(showNotesValue(false))).toBe(false);
    expect(parseShowNotes(showNotesValue(true))).toBe(true);
  });

  it('29.273 the chip counts DISTINCT notes, the legend names a note only while notes are shown and any exist; control: switching them off empties the scene', () => {
    const read = notedRead();
    expect(flowSummary(read).notes).toBe(5);
    expect(legendOf(read, true).some((i) => i.kind === 'note')).toBe(true);
    expect(legendOf(read, false).some((i) => i.kind === 'note')).toBe(false);
    expect(legendOf(readOf([readNode('A')], []), true).some((i) => i.kind === 'note')).toBe(false);
    const on = sceneInputOf(read, { phone: false, orientation: 'landscape', showNotes: true });
    const off = sceneInputOf(read, { phone: false, orientation: 'landscape', showNotes: false });
    expect(on.nodes[0]!.notes).toHaveLength(5);
    expect(off.nodes.every((n) => n.notes.length === 0)).toBe(true);
    // a note is not a node: the order, the edges and the tickets do not change with the switch
    expect(off.nodes.map((n) => n.id)).toEqual(on.nodes.map((n) => n.id));
    expect(off.edges).toEqual(on.edges);
  });
});

describe('a selected note (spec WG-7)', () => {
  it('29.274 a note names its title and every ticket of the flow it is attached to; a note on two tickets is one note; control: an unknown note is null', () => {
    const read = notedRead();
    expect(noteInspectorOf(read, 'n1')).toEqual({
      id: 'n1',
      title: 'Note n1',
      tickets: [
        { id: 'A', label: 'GN-A', title: 'Title A' },
        { id: 'B', label: 'GN-B', title: 'Title B' },
      ],
    });
    expect(noteInspectorOf(read, 'n3')!.tickets).toEqual([{ id: 'A', label: 'GN-A', title: 'Title A' }]);
    expect(noteInspectorOf(read, 'gone')).toBeNull();
  });

  // planner ruling 2026-10-04: T10-Q1 — the "+N notes" block opens the ticket's Notes (spec WG-7), so nothing here lists a ticket's notes
  it('29.274 a draft is named "Draft" and a note detached from a ticket leaves it; a note behind "+N notes" is still its ticket\'s, and the block itself names no note', () => {
    const read = readOf([readNode('A', { draft: true, notes: [{ id: 'n1', title: 'Brief' }] })], []);
    expect(noteInspectorOf(read, 'n1')!.tickets[0]!.label).toBe('Draft');
    const noted = notedRead();
    // n5 sits behind "+2 notes" on the canvas and is still a note of A (the list and the Notes section name it)
    expect(noteInspectorOf(noted, 'n5')).toEqual({ id: 'n5', title: 'Note n5', tickets: [{ id: 'A', label: 'GN-A', title: 'Title A' }] });
    // the block's id is `more`, which names no note
    expect(noteInspectorOf(noted, 'more')).toBeNull();
    const detached = { ...noted, nodes: noted.nodes.map((n) => (n.id === 'B' ? { ...n, notes: [] } : n)) };
    expect(noteInspectorOf(detached, 'n1')!.tickets.map((t) => t.id)).toEqual(['A']);
  });

  it('29.275 the accessible list names a ticket\'s notes whether or not the canvas shows them; a ticket without notes names none', () => {
    const rows = listRows(decisionRead());
    expect(rows.find((r) => r.id === 'A')!.text).toContain('. Notes: Pitch brief, Client call');
    expect(rows.find((r) => r.id === 'C')!.text).not.toContain('Notes');
  });
});
