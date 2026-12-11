// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { FlowRead } from '@gisik-nokma/domain';
import { autoMoveRows, formatDay, formatMoveTime, inspectorOf, loopBodyIds, stateSentence } from '../../src/workflow-graph/inspector-model.js';
import { decisionRead, readEdge, readNode, readOf } from '../../src/workflow-graph/testing.js';

const BACKLOG = { id: 'backlog', name: 'Backlog', category: 'open' } as const;

/** A > M > D (Yes > B, No > C), B > E, C > E, D > A loop: the body of the loop is A, M and D; B, C and E come after the Decision. */
function loopRead(): FlowRead {
  return readOf(
    [readNode('A'), readNode('M'), readNode('D', { kind: 'decision', typeId: 'decision' }), readNode('B'), readNode('C'), readNode('E', { state: BACKLOG, round: 1 })],
    [readEdge('A', 'M'), readEdge('M', 'D'), readEdge('D', 'B', 'Yes'), readEdge('D', 'C', 'No'), readEdge('B', 'E'), readEdge('C', 'E'), readEdge('D', 'A', 'Needs rework', { loop: true })],
    { rootId: 'A' },
  );
}

describe('the inspector model (spec WG-3, ES-5)', () => {
  it('29.263 a Backlog ticket says where it will move by itself; a started one says its state; control: the same ticket in To do says its state', () => {
    const read = readOf(
      [readNode('1', { key: 'GN-150' }), readNode('2', { key: 'GN-151', kind: 'decision', typeId: 'decision' }), readNode('3', { key: 'GN-152', state: BACKLOG, initialStateName: 'To do' })],
      [readEdge('1', '3'), readEdge('2', '3', 'Yes')],
    );
    const three = read.nodes[2]!;
    expect(stateSentence(read, three)).toBe('Moves to To do when GN-150 closes or GN-151 chooses Yes. Nobody has to move it.');
    expect(stateSentence(read, { ...three, waitForAll: true })).toBe('Moves to To do when GN-150 closes and GN-151 chooses Yes. Nobody has to move it.');
    expect(stateSentence(read, { ...three, state: { id: 'todo', name: 'To do', category: 'open' } })).toBe('Currently To do.');
    expect(stateSentence(readOf([readNode('1', { state: BACKLOG })], []), readNode('1', { state: BACKLOG }))).toBe('In Backlog.');
    expect(stateSentence(read, readNode('9', { draft: true }))).toBe('A draft. Only you can see it until the flow is published.');
    // the sentence in the one-source case is the spec's own
    const one = readOf([readNode('1', { key: 'GN-150' }), readNode('3', { state: BACKLOG })], [readEdge('1', '3')]);
    expect(stateSentence(one, one.nodes[1]!)).toBe('Moves to To do when GN-150 closes. Nobody has to move it.');
    // the state it moves to is the ticket's own first state, not a constant
    expect(stateSentence(one, { ...one.nodes[1]!, initialStateName: 'Ready' })).toBe('Moves to Ready when GN-150 closes. Nobody has to move it.');
    // a back edge is not something it waits for (D-W3-29): A in Backlog has S forward and the loop D to A
    const looped = decisionRead();
    expect(stateSentence(looped, { ...looped.nodes[1]!, state: BACKLOG })).toBe('Moves to To do when GN-160 closes. Nobody has to move it.');
  });

  it('29.263 the header, the switch, Comes after and Leads to come from the read in flow order; a loop edge is "leads to" (last) and never "comes after"', () => {
    const read = decisionRead();
    const d = inspectorOf(read, 'D')!;
    expect(d).toMatchObject({
      id: 'D',
      ref: 'GN-162',
      typeLabel: 'Decision',
      title: 'Build the page in-house?',
      isDecision: true,
      assignee: 'Ama Rangsa',
      state: { name: 'Done', category: 'terminal' },
      sentence: 'Currently Done.',
    });
    expect(inspectorOf(read, 'D')!.due).toBeNull();
    expect(inspectorOf({ ...read, nodes: read.nodes.map((n) => (n.id === 'D' ? { ...n, dueDate: '2026-10-02' } : n)) }, 'D')!.due).toBe('2 Oct');
    expect(formatDay('2026-01-09')).toBe('9 Jan');
    expect(d.comesAfter.map((r) => r.other.label)).toEqual(['GN-161']);
    expect(d.leadsTo.map((r) => `${r.other.label}:${r.label}:${r.loop}`)).toEqual(['GN-163:Yes:false', 'GN-165:No:false', 'GN-161:Needs rework:true']);
    // the fixture's edges already arrive Yes, No, loop: the same read with its edges reversed must sort to the same rows
    const reversed = { ...read, edges: [...read.edges].reverse() };
    expect(inspectorOf(reversed, 'D')!.leadsTo.map((r) => r.other.label)).toEqual(['GN-163', 'GN-165', 'GN-161']);
    expect(inspectorOf(reversed, 'E')!.comesAfter.map((r) => r.other.label)).toEqual(['GN-163', 'GN-165']);
    const a = inspectorOf(read, 'A')!;
    // the loop edge D to A does not make D "come after" for A's incoming list
    expect(a.comesAfter.map((r) => r.other.label)).toEqual(['GN-160']);
    expect(a.leadsTo.map((r) => r.other.label)).toEqual(['GN-162']);
    // a start ticket has nothing leading here: no switch; the end-of-flow ticket with sources has one
    expect(inspectorOf(read, 'S')!.waitForAll.shown).toBe(false);
    expect(inspectorOf(read, 'E')!.waitForAll).toEqual({ shown: true, on: true });
    // one source is enough to draw it (C has only D's "No")
    expect(inspectorOf(read, 'C')!.waitForAll).toEqual({ shown: true, on: false });
    expect(inspectorOf(read, 'C')!.typeLabel).toBeNull();
    expect(inspectorOf(read, 'nope')).toBeNull();
  });

  it('29.263 the Rework estimate shows for the body of a loop and for round 2 or more only; control: the ticket after the Decision has none', () => {
    const read = loopRead();
    expect([...loopBodyIds(read)].sort()).toEqual(['A', 'D', 'M']);
    for (const id of ['A', 'M', 'D']) expect(inspectorOf(read, id)!.reworkEstimate.shown, id).toBe(true);
    for (const id of ['B', 'C', 'E']) expect(inspectorOf(read, id)!.reworkEstimate.shown, id).toBe(false);
    const rounds = readOf([readNode('x', { round: 2, reworkEstimate: 3 })], []);
    expect(inspectorOf(rounds, 'x')!.reworkEstimate).toEqual({ shown: true, value: 3 });
    // a ticket on a path that passes through without reaching D is not in the body
    const side = readOf(
      [readNode('A'), readNode('D', { kind: 'decision' }), readNode('Z')],
      [readEdge('A', 'D'), readEdge('A', 'Z'), readEdge('D', 'A', 'again', { loop: true })],
    );
    expect(loopBodyIds(side).has('Z')).toBe(false);
  });

  it('29.263 the flow\'s automatic moves are the last five, newest first, in IST, in the spec\'s words; a cause the viewer cannot see is not named', () => {
    const read = decisionRead();
    const moves = (extra: Array<Partial<FlowRead['autoMoves'][number]> & { ticketId: string; at: string }>): FlowRead => ({
      ...read,
      autoMoves: extra.map((m) => ({ kind: 'led-to', becauseTicketId: null, pass: null, outcome: null, ...m })),
    });
    const rows = autoMoveRows(
      moves([
        { ticketId: 'E', at: '2026-10-02T12:34:00Z', kind: 'led-to', becauseTicketId: 'C' },
        { ticketId: 'A', at: '2026-10-03T04:30:00Z', kind: 'reopened-by-flow', becauseTicketId: 'D', outcome: 'Needs rework', pass: 2 },
        { ticketId: 'B', at: '2026-10-02T10:00:00Z', kind: 'branch-not-taken', becauseTicketId: 'D', outcome: 'No', pass: 2 },
        { ticketId: 'F', at: '2026-10-01T10:00:00Z', kind: 'led-to', becauseTicketId: 'hidden' },
        { ticketId: 'S', at: '2026-09-30T10:00:00Z', kind: 'led-to', becauseTicketId: 'A' },
        { ticketId: 'C', at: '2026-09-29T10:00:00Z', kind: 'led-to', becauseTicketId: 'A' },
        { ticketId: 'ghost', at: '2026-10-04T10:00:00Z', kind: 'led-to', becauseTicketId: 'A' },
      ]),
    );
    expect(rows.map((r) => r.text)).toEqual([
      'GN-161 Reopened by the flow, because GN-162 chose Needs rework (pass 2), 3 Oct 10:00',
      'GN-166 Moved to To do automatically, because GN-165 was closed, 2 Oct 18:04',
      'GN-163 Closed as not taken, because GN-162 chose No (pass 2), 2 Oct 15:30',
      "GN-168 Moved to To do automatically, because a step you can't see was closed, 1 Oct 15:30",
      'GN-160 Moved to To do automatically, because GN-161 was closed, 30 Sep 15:30',
    ]);
    // a Decision that led to it is named by what it chose
    const viaDecision = autoMoveRows(moves([{ ticketId: 'C', at: '2026-10-02T10:00:00Z', becauseTicketId: 'D', outcome: 'No' }]));
    expect(viaDecision[0]!.text).toBe('GN-165 Moved to To do automatically, because GN-162 chose No, 2 Oct 15:30');
    // planner ruling 2026-10-04: T8-Q1 — a reopen or a not-taken close caused by a Decision the viewer cannot see names neither it nor its outcome
    const viaHidden = autoMoveRows(
      moves([
        { ticketId: 'A', at: '2026-10-03T04:30:00Z', kind: 'reopened-by-flow', becauseTicketId: 'hidden', outcome: 'Needs rework', pass: 2 },
        { ticketId: 'B', at: '2026-10-02T10:00:00Z', kind: 'branch-not-taken', becauseTicketId: null, outcome: 'No', pass: 2 },
      ]),
    );
    expect(viaHidden.map((r) => r.text)).toEqual([
      "GN-161 Reopened by the flow, because a decision you can't see was made, 3 Oct 10:00",
      "GN-163 Closed as not taken, because a decision you can't see was made, 2 Oct 15:30",
    ]);
    expect(formatMoveTime('2026-10-02T18:29:59Z')).toBe('2 Oct 23:59');
    expect(formatMoveTime('2026-10-02T18:30:00Z')).toBe('3 Oct 00:00');
    expect(autoMoveRows({ ...read, autoMoves: [] })).toEqual([]);
  });
});
