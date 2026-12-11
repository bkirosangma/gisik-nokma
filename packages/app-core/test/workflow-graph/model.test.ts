// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { diffReads, highlightIds } from '../../src/workflow-graph/flow-diff.js';
import { flowSummary, initialsOf, legendOf, sceneInputOf } from '../../src/workflow-graph/flow-model.js';
import { afterClause, edgeTooltip, listRows, nodeLabel, notTakenChip, draftBanner, ticketsInFlowLabel } from '../../src/workflow-graph/flow-sentences.js';
import { decisionRead, readEdge, readNode, readOf } from '../../src/workflow-graph/testing.js';

const OPTIONS = { phone: false, orientation: 'landscape' as const, showNotes: true };

describe('29.260 a FlowRead as the drawing package\'s input', () => {
  it('29.260 the nodes keep the read\'s order; Start and End come from the read; status words, initials, Not-taken chips and a Decision\'s passes map over; a hole drops its edge', () => {
    const read = decisionRead();
    const input = sceneInputOf(read, OPTIONS);
    expect(input.nodes.map((n) => n.id)).toEqual(['S', 'A', 'D', 'B', 'C', 'E', 'F', 'G']);
    expect(input.nodes.filter((n) => n.start).map((n) => n.id)).toEqual(['S']);
    expect(input.nodes.filter((n) => n.end).map((n) => n.id)).toEqual(['G']);
    const a = input.nodes[1]!;
    expect(a).toMatchObject({ key: 'GN-161', statusWord: 'Done', category: 'terminal', assigneeInitials: 'TM', shape: 'ticket', notes: [{ id: 'n1', title: 'Pitch brief' }, { id: 'n2', title: 'Client call' }] });
    const d = input.nodes[2]!;
    expect(d).toMatchObject({ shape: 'decision', outcome: 'No', passCount: 2, assigneeInitials: 'AR' });
    expect(input.nodes[3]!.notTaken).toEqual({ chip: 'Not taken (pass 2)', tooltip: 'Not taken, pass 2, via GN-162 Build the page in-house? (chose No)' });
    expect(input.nodes[5]).toMatchObject({ round: 2, waitForAll: true, outcome: null });
    expect(input.nodes[7]).toMatchObject({ draft: true, key: null });
    expect(input.edges.map((e) => e.id)).toEqual(['S>A', 'A>D', 'D>B', 'D>C', 'B>E', 'C>E', 'E>F', 'F>G', 'D>A', 'C~F']);
    expect(input.edges.find((e) => e.id === 'N~C')).toBeUndefined();
    expect(input).toMatchObject({ orientation: 'landscape', phone: false });
    // controls: the switch empties the notes, and a phone passes through
    // (A, not S: S has no notes, so an S leg passes whether or not the switch is read)
    expect(sceneInputOf(read, { ...OPTIONS, showNotes: false }).nodes[1]!.notes).toEqual([]);
    expect(sceneInputOf(read, { phone: true, orientation: 'portrait', showNotes: true })).toMatchObject({ phone: true, orientation: 'portrait' });
  });

  it('29.260 edge tooltips: a loop says where it goes, an unchosen branch says so, an earlier pass is named; control: a plain edge has none', () => {
    const read = decisionRead();
    const byId = new Map(read.nodes.map((n) => [n.id, n] as const));
    const edge = (id: string) => read.edges.find((e) => e.id === id)!;
    expect(edgeTooltip(edge('D>A'), byId)).toBe('Loops back to GN-161. Choosing it reopens GN-161 and puts the steps after it back in Backlog. (not chosen)');
    expect(edgeTooltip(edge('D>B'), byId)).toBe('not chosen, pass 1');
    expect(edgeTooltip(edge('D>C'), byId)).toBe('pass 2');
    expect(edgeTooltip({ ...edge('D>C'), takenPasses: [1, 2] }, byId)).toBe('passes 1, 2');
    expect(edgeTooltip(edge('A>D'), byId)).toBeNull();
    expect(notTakenChip(1)).toBe('Not taken');
    expect(notTakenChip(3)).toBe('Not taken (pass 3)');
    // a Decision the viewer cannot see is not named
    expect(sceneInputOf({ ...read, nodes: read.nodes.filter((n) => n.id !== 'D'), edges: read.edges.filter((e) => e.from !== 'D' && e.to !== 'D') }, OPTIONS).nodes.find((n) => n.id === 'B')!.notTaken!.tooltip).toBe('Not taken, pass 2 (chose No)');
    // nor is a loop target the viewer cannot see
    expect(edgeTooltip({ ...edge('D>A'), to: 'gone' }, byId)).toBe('Loops back to an earlier step. Choosing it reopens an earlier step and puts the steps after it back in Backlog. (not chosen)');
  });

  it('29.260 initials are the first and last words\' first letters, from code points; nobody is null', () => {
    expect(initialsOf('Ama Rangsa')).toBe('AR');
    expect(initialsOf('  Jangjang  Sangma Marak ')).toBe('JM');
    expect(initialsOf('Ama')).toBe('AM');
    expect(initialsOf('A')).toBe('A');
    expect(initialsOf('𝒜da Lovelace')).toBe('𝒜L');
    expect(initialsOf('')).toBeNull();
    expect(initialsOf(null)).toBeNull();
  });

  it('29.260 the header counts distinct notes and the legend names this flow\'s states, specials first; control: a flow of one has neither', () => {
    const read = decisionRead();
    expect(flowSummary(read)).toEqual({ tickets: 8, leadsTo: 9, blocks: 1, notes: 2, drafts: 1, waitsForAll: true });
    // the fixture also carries a blocks edge whose source is a hidden ticket: it is a hole, drawn and counted by nobody
    expect(read.edges.filter((e) => e.kind === 'blocks')).toHaveLength(2);
    expect(legendOf(read, true).map((i) => i.label)).toEqual(['Waits for all incoming', 'Draft', 'Note', 'Not taken', 'Loop, times taken', 'Done', 'In progress', 'To do']);
    expect(legendOf(read, false).map((i) => i.label)).not.toContain('Note');
    const shared = readOf([readNode('X', { notes: [{ id: 'n9', title: 'Shared' }] }), readNode('Y', { notes: [{ id: 'n9', title: 'Shared' }] })], [readEdge('X', 'Y')]);
    expect(flowSummary(shared).notes).toBe(1);
    const one = readOf([readNode('Z')], []);
    expect(flowSummary(one)).toEqual({ tickets: 1, leadsTo: 0, blocks: 0, notes: 0, drafts: 0, waitsForAll: false });
    expect(legendOf(one, true)).toEqual([{ kind: 'status', label: 'To do', category: 'open' }]);
    expect(sceneInputOf(one, OPTIONS).nodes[0]).toMatchObject({ start: true, end: true });
    expect(ticketsInFlowLabel(1)).toBe('1 ticket in this flow');
    expect(ticketsInFlowLabel(13)).toBe('13 tickets in this flow');
    expect(draftBanner(3)).toEqual({ lead: '3 drafts in this flow.', rest: 'Only you can see them. Publishing makes every draft a Backlog ticket.' });
    expect(draftBanner(1).lead).toBe('1 draft in this flow.');
  });

  it('29.260 the accessible list is in flow order with "after" clauses and notes; a loop is not "after"; control: a root has no clause', () => {
    const read = decisionRead();
    const rows = listRows(read);
    expect(rows.map((r) => r.id)).toEqual(['S', 'A', 'D', 'B', 'C', 'E', 'F', 'G']);
    expect(rows[0]!.text).toBe('GN-160 Write homepage copy');
    expect(rows[1]!.text).toBe('GN-161 Design homepage, after GN-160. Notes: Pitch brief, Client call');
    expect(rows[2]!.text).toBe('GN-162 Build the page in-house?, after GN-161');
    expect(rows[3]!.text).toBe('GN-163 Build the page in-house, after GN-162 (Yes)');
    expect(rows[5]!.text).toBe('GN-166 Review the agency build, after GN-163 and GN-165');
    expect(rows[7]!.text).toBe('Draft Announce the launch, after GN-168');
    expect(afterClause(read, read.nodes[0]!)).toBe('');
    // the edges arrive in REVERSE flow order, so the clause's order comes from the sort, not from the edge array
    const three = readOf([readNode('P'), readNode('Q'), readNode('R'), readNode('S')], [readEdge('R', 'S'), readEdge('Q', 'S', 'Yes'), readEdge('P', 'S')]);
    expect(afterClause(three, three.nodes[3]!)).toBe('after GN-P, GN-Q (Yes) and GN-R');
    expect(nodeLabel({ key: null, draft: false })).toBe('Draft');
  });

  it('29.260 two reads of one flow differ by what a person would see change; another flow is a new picture; control: the same read is no change', () => {
    const before = decisionRead();
    const after = { ...before, nodes: before.nodes.map((n) => (n.id === 'C' ? { ...n, state: { id: 'done', name: 'Done', category: 'terminal' as const } } : n)).concat([readNode('H', { title: 'New' })]).filter((n) => n.id !== 'G') };
    const change = diffReads(before, after);
    expect(change).toEqual({ added: ['H'], removed: ['G'], changed: ['C'] });
    expect(highlightIds(change)).toEqual(['H', 'C']);
    expect(diffReads(before, before)).toEqual({ added: [], removed: [], changed: [] });
    expect(diffReads(null, before)).toEqual({ added: [], removed: [], changed: [] });
    expect(diffReads(before, { ...after, flowId: 'other' })).toEqual({ added: ['S', 'A', 'D', 'B', 'C', 'E', 'F', 'H'], removed: [], changed: [] });
  });
});
