// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { DecidePlanRead } from '@gisik-nokma/domain';
import { diffReads, highlightIds } from '../../src/workflow-graph/flow-diff.js';
import {
  alternateRowsOf,
  canConfirm,
  CLEAR_LABEL,
  CLOSE_NOT_TAKEN,
  closeStartedOf,
  confirmationOf,
  decideModelOf,
  DECIDE_HEADING,
  decisionExtrasOf,
  finishStateOf,
  HIDDEN_MOVES_COPY,
  KEEP_GOING,
  passRowsOf,
  PASSES_HEADING,
  RECORD_ONLY,
  RECORD_ONLY_ID,
  RECORD_ONLY_NOTE,
} from '../../src/workflow-graph/decide-model.js';
import { decisionRead, readEdge, readNode, readOf } from '../../src/workflow-graph/testing.js';

const plan = (over: Partial<DecidePlanRead> = {}): DecidePlanRead => ({ moves: [], hiddenMoves: false, started: [], blocked: null, ...over });
const NO_NAMES = (): string | null => null;

describe('29.280 the Decide choices (DC-6)', () => {
  it('29.280 one choice per outgoing label in the inspector order (flow order, a loop last), the chosen one marked, Clear only when there is an outcome; control: a pending Decision marks none and offers no Clear', () => {
    const read = decisionRead();
    const model = decideModelOf(read, 'D')!;
    expect(model.choices).toEqual([
      { label: 'Yes', chosen: false },
      { label: 'No', chosen: true },
      { label: 'Needs rework', chosen: false },
    ]);
    expect(model).toMatchObject({ decisionId: 'D', outcome: 'No', canClear: true, disabled: null });
    // flow order, not the order the edges arrive in: the fixture's edge array is already Yes, No, so this read lists them No first
    const reversed = readOf([readNode('D', { kind: 'decision' }), readNode('B'), readNode('C')], [readEdge('D', 'C', 'No'), readEdge('D', 'B', 'Yes')]);
    expect(decideModelOf(reversed, 'D')!.choices.map((c) => c.label)).toEqual(['Yes', 'No']);
    const pending = { ...read, nodes: read.nodes.map((n) => (n.id === 'D' ? { ...n, outcome: null } : n)) };
    expect(decideModelOf(pending, 'D')).toMatchObject({ canClear: false, choices: [{ chosen: false }, { chosen: false }, { chosen: false }] });
    expect(decideModelOf(read, 'C')).toBeNull(); // an ordinary ticket has no control
    expect(decideModelOf(read, 'missing')).toBeNull();
  });

  it('29.280 a label spelled twice with other case or spacing is one choice, and the match to the outcome ignores case; an outcome no label carries marks none but can still be cleared', () => {
    const nodes = [readNode('D', { kind: 'decision', outcome: ' YES ' }), readNode('B'), readNode('C'), readNode('X', { outcome: null })];
    const read = readOf(nodes, [readEdge('D', 'B', 'Yes'), readEdge('D', 'C', 'yes ')]);
    expect(decideModelOf(read, 'D')!.choices).toEqual([{ label: 'Yes', chosen: true }]);
    const orphan = readOf([readNode('D', { kind: 'decision', outcome: 'Gone' }), readNode('B')], [readEdge('D', 'B', 'Yes')]);
    expect(decideModelOf(orphan, 'D')).toMatchObject({ choices: [{ label: 'Yes', chosen: false }], canClear: true });
  });

  it('29.280 the control says why it cannot be used: a draft, a Decision that was not taken, and a Decision whose links have no names; control: each of those is enabled once fixed', () => {
    const base = (over: Parameters<typeof readNode>[1]) => readOf([readNode('D', { kind: 'decision', ...over }), readNode('B')], [readEdge('D', 'B', 'Yes')]);
    expect(decideModelOf(base({}), 'D')!.disabled).toBeNull();
    expect(decideModelOf(base({ draft: true }), 'D')!.disabled).toBe('Publish the flow before choosing.');
    expect(decideModelOf(base({ resolution: { kind: 'not-taken', decisionTicketId: 'Z', outcome: 'No', pass: 1 } }), 'D')!.disabled).toBe('This decision was not taken, so it cannot be decided.');
    const unnamed = readOf([readNode('D', { kind: 'decision', outcome: 'Yes' }), readNode('B')], [readEdge('D', 'B', null)]);
    expect(decideModelOf(unnamed, 'D')).toMatchObject({ choices: [], disabled: 'Name the branches first. Each link from this decision needs a name.', canClear: false });
  });
});

describe('29.281 the confirmation (PS-6)', () => {
  const read = decisionRead();

  it('29.281 a branch closes what it leaves, a loop reopens and parks, and a mix reads as one sentence; control: a plan that moves nothing else is written without asking', () => {
    expect(confirmationOf(read, plan({ moves: [{ ticketId: 'B', kind: 'not-taken' }, { ticketId: 'C', kind: 'not-taken' }] })).summary).toBe('This closes GN-163 and GN-165 as Not taken.');
    expect(confirmationOf(read, plan({ moves: [{ ticketId: 'A', kind: 'reopen' }, { ticketId: 'E', kind: 'backlog' }] })).summary).toBe('This reopens GN-161 and puts GN-166 back in Backlog.');
    expect(
      confirmationOf(read, plan({ moves: [{ ticketId: 'A', kind: 'reopen' }, { ticketId: 'E', kind: 'backlog' }, { ticketId: 'B', kind: 'not-taken' }] })).summary,
    ).toBe('This reopens GN-161, puts GN-166 back in Backlog and closes GN-163 as Not taken.');
    expect(confirmationOf(read, plan())).toEqual({ needed: false, summary: null, hidden: null, started: [], blocked: null });
  });

  it('29.281 steps the person cannot see are one sentence with no count; a move of a ticket that left the read is not named; control: nothing hidden says nothing', () => {
    const hidden = confirmationOf(read, plan({ moves: [{ ticketId: 'B', kind: 'not-taken' }], hiddenMoves: true }));
    expect(hidden.hidden).toBe("Some steps you can't see will also move.");
    expect(hidden.hidden).toBe(HIDDEN_MOVES_COPY);
    expect(hidden.hidden).not.toMatch(/\d/);
    expect(confirmationOf(read, plan({ moves: [{ ticketId: 'B', kind: 'not-taken' }] })).hidden).toBeNull();
    const gone = confirmationOf(read, plan({ moves: [{ ticketId: 'left', kind: 'not-taken' }] }));
    expect(gone).toMatchObject({ summary: null, needed: false });
    expect(confirmationOf(read, plan({ hiddenMoves: true })).needed).toBe(true);
  });

  it('29.281 each started ticket is a question, Confirm needs an answer to every one, and closeStarted carries only the ones to close in the order asked; control: keeping all of them sends none', () => {
    const c = confirmationOf(read, plan({ started: ['C', 'E'] }));
    expect(c.needed).toBe(true);
    expect(c.started).toEqual([
      { ticketId: 'C', text: 'GN-165 is already in progress on the branch you are leaving. Close it as Not taken, or keep it going?' },
      { ticketId: 'E', text: 'GN-166 is already in progress on the branch you are leaving. Close it as Not taken, or keep it going?' },
    ]);
    expect(canConfirm(c, {})).toBe(false);
    expect(canConfirm(c, { C: 'close' })).toBe(false);
    expect(canConfirm(c, { C: 'close', E: 'keep' })).toBe(true);
    expect(closeStartedOf(c, { C: 'close', E: 'keep' })).toEqual(['C']);
    expect(closeStartedOf(c, { E: 'close', C: 'close' })).toEqual(['C', 'E']);
    expect(closeStartedOf(c, { C: 'keep', E: 'keep' })).toEqual([]);
    expect(canConfirm(confirmationOf(read, plan({ moves: [{ ticketId: 'B', kind: 'not-taken' }] })), {})).toBe(true);
  });

  it('29.281 a blocked plan says which ticket and why, names nothing it cannot see, and can never be confirmed; an unknown reason still gets a sentence', () => {
    const c = confirmationOf(read, plan({ blocked: { ticketId: 'C', reason: 'child-open', sentence: 'This choice cannot be applied: child-open.' } }));
    expect(c.blocked).toBe('GN-165 Brief the agency still has unfinished work under it, so it cannot be closed. Nothing was changed.');
    // a blocker id the read does not hold (a hidden ticket) is never named, not even by its id
    expect(confirmationOf(read, plan({ blocked: { ticketId: 'N', reason: 'child-open', sentence: 'This choice cannot be applied: child-open.' } })).blocked).toBe('A step you cannot see still has unfinished work under it, so it cannot be closed. Nothing was changed.');
    expect(c.needed).toBe(true);
    expect(canConfirm(c, {})).toBe(false);
    expect(canConfirm(confirmationOf(read, plan({ started: ['C'], blocked: { ticketId: 'C', reason: 'child-open', sentence: 'This choice cannot be applied: child-open.' } })), { C: 'keep' })).toBe(false);
    expect(confirmationOf(read, plan({ blocked: { ticketId: null, reason: 'parent-finished', sentence: 'This choice cannot be applied: a step you cannot see is blocking it.' } })).blocked).toBe('A step you cannot see sits under a finished parent, so it cannot be moved. Nothing was changed.');
    expect(confirmationOf(read, plan({ blocked: { ticketId: 'C', reason: 'something-new', sentence: 'This choice cannot be applied: something-new.' } })).blocked).toBe('GN-165 Brief the agency cannot be changed by this choice. Nothing was changed.');
  });

  it('29.281 a Decision that cannot reach its usual finished state is asked where it finishes, even when nothing else moves; Confirm needs the answer; recording only closes nothing and drops the started questions; control: no question when the dry run sends none', () => {
    const asked = confirmationOf(read, plan({ finish: { options: [{ id: 'dropped', name: 'Dropped' }] } }));
    expect(asked.needed).toBe(true);
    expect(asked.finish).toEqual({
      text: 'This decision cannot move straight to its usual finished state from where it is. Where should it finish?',
      options: [{ id: 'dropped', label: 'Dropped' }, { id: RECORD_ONLY_ID, label: RECORD_ONLY }],
    });
    expect(canConfirm(asked, {})).toBe(false);
    expect(canConfirm(asked, {}, undefined)).toBe(false);
    expect(canConfirm(asked, {}, 'dropped')).toBe(true);
    expect(canConfirm(asked, {}, null)).toBe(true);
    expect(finishStateOf(undefined)).toBeUndefined();
    expect(finishStateOf('dropped')).toBe('dropped');
    expect(finishStateOf(RECORD_ONLY_ID)).toBeNull();
    // a started ticket still needs its answer when the Decision does finish, and none when only the outcome is recorded
    const both = confirmationOf(read, plan({ started: ['C'], finish: { options: [] } }));
    expect(both.finish!.text).toBe('This decision has no way to a finished state from where it is. The choice can still be recorded.');
    expect(both.finish!.options).toEqual([{ id: RECORD_ONLY_ID, label: RECORD_ONLY }]);
    expect(canConfirm(both, {}, 'x')).toBe(false);
    expect(canConfirm(both, { C: 'keep' }, 'x')).toBe(true);
    expect(canConfirm(both, {}, null)).toBe(true);
    expect(closeStartedOf(both, { C: 'close' }, 'x')).toEqual(['C']);
    expect(closeStartedOf(both, { C: 'close' }, null)).toEqual([]);
    // blocked still wins, and a plan with no question has no `finish` key
    expect(canConfirm(confirmationOf(read, plan({ finish: { options: [] }, blocked: { ticketId: 'C', reason: 'child-open', sentence: 's' } })), {}, null)).toBe(false);
    expect('finish' in confirmationOf(read, plan())).toBe(false);
    expect(RECORD_ONLY_NOTE).not.toMatch(/ — | · /);
    expect([asked.finish!.text, both.finish!.text, RECORD_ONLY, RECORD_ONLY_NOTE].join('\n')).not.toMatch(/ — | · |\b(job|jobs|stage|stages)\b/i);
  });

  it('29.281 the words carry neither " — " nor " · " (23.191) and none of the banned words (23.190)', () => {
    const c = confirmationOf(read, plan({ moves: [{ ticketId: 'A', kind: 'reopen' }, { ticketId: 'E', kind: 'backlog' }, { ticketId: 'B', kind: 'not-taken' }], hiddenMoves: true, started: ['C'], blocked: { ticketId: 'C', reason: 'child-open', sentence: 'This choice cannot be applied: child-open.' } }));
    const all = [DECIDE_HEADING, CLEAR_LABEL, KEEP_GOING, CLOSE_NOT_TAKEN, PASSES_HEADING, c.summary, c.hidden, c.blocked, ...c.started.map((q) => q.text)].join('\n');
    expect(all).not.toMatch(/ — | · /);
    expect(all).not.toMatch(/\b(job|jobs|stage|stages)\b/i);
  });
});

describe('29.282 passes, alternates and the Not-taken line (PS-7, PS-8, PS-10)', () => {
  it('29.282 a pass reads "Pass n, outcome, chosen by person, time" with each revision after it; a cleared pass says so; a person nobody names is left out; control: the earlier pass is listed as it was', () => {
    const d = decisionRead().nodes.find((n) => n.id === 'D')!;
    expect(passRowsOf(d, (id) => (id === 'u1' ? 'Ama Rangsa' : null))).toEqual([
      { pass: 1, text: 'Pass 1, Yes, chosen by Ama Rangsa, 25 Sep 11:40' },
      { pass: 2, text: 'Pass 2, No, chosen by Ama Rangsa, 2 Oct 16:05' },
    ]);
    expect(passRowsOf(d, NO_NAMES)[0]!.text).toBe('Pass 1, Yes, 25 Sep 11:40');
    const revised = {
      ...d,
      passes: [
        { pass: 1, outcome: 'Need more info', by: 'u2', at: '2026-10-02T08:50:00Z', revisions: [{ from: 'Yes', to: 'Need more info', by: 'u2', at: '2026-10-02T09:30:00Z' }] },
        { pass: 2, outcome: null, by: 'u2', at: '2026-10-03T04:30:00Z', revisions: [{ from: 'Yes', to: null, by: 'u2', at: '2026-10-03T04:31:00Z' }] },
      ],
    };
    expect(passRowsOf(revised, () => 'Jangjang Sangma').map((r) => r.text)).toEqual([
      'Pass 1, Need more info, chosen by Jangjang Sangma, 2 Oct 14:20 (revised from Yes to Need more info, 2 Oct 15:00)',
      'Pass 2, no outcome, chosen by Jangjang Sangma, 3 Oct 10:00 (revised from Yes to no outcome, 3 Oct 10:01)',
    ]);
  });

  it('29.282 a ticket on exactly one branch names the other branch\'s first ticket and the Decision it is via; a first ticket the viewer cannot see is not named; control: a ticket with no alternates has none', () => {
    const read = decisionRead();
    const b = { ...read.nodes.find((n) => n.id === 'B')!, alternates: [{ viaDecisionId: 'D', outcome: 'No', firstTicketId: 'C' }, { viaDecisionId: 'D', outcome: 'Later', firstTicketId: 'hidden' }] };
    expect(alternateRowsOf(read, b)).toEqual([{ ticketId: 'C', text: 'Alternate of GN-165 Brief the agency, via GN-162 Build the page in-house? (No)' }]);
    expect(alternateRowsOf(read, read.nodes.find((n) => n.id === 'C')!)).toEqual([]);
    const loose = { ...b, alternates: [{ viaDecisionId: 'gone', outcome: 'No', firstTicketId: 'C' }] };
    expect(alternateRowsOf(read, loose)[0]!.text).toBe('Alternate of GN-165 Brief the agency (No)');
  });

  it('29.282 a Not-taken ticket reads its resolution with the pass and the Decision; the extras of an ordinary ticket are empty; control: a Decision has its control and its passes', () => {
    const read = decisionRead();
    expect(decisionExtrasOf(read, 'B', NO_NAMES)).toEqual({ decide: null, passes: [], alternates: [], resolution: 'Not taken, pass 2, via GN-162 Build the page in-house? (chose No)' });
    expect(decisionExtrasOf(read, 'C', NO_NAMES)).toEqual({ decide: null, passes: [], alternates: [], resolution: null });
    const d = decisionExtrasOf(read, 'D', NO_NAMES)!;
    expect(d.decide).toMatchObject({ decisionId: 'D', outcome: 'No', canClear: true });
    expect(d.passes.map((p) => p.text)).toEqual(['Pass 1, Yes, 25 Sep 11:40', 'Pass 2, No, 2 Oct 16:05']);
    expect(decisionExtrasOf(read, 'D', () => 'Ama Rangsa')!.passes[0]!.text).toBe('Pass 1, Yes, chosen by Ama Rangsa, 25 Sep 11:40');
    expect(d.resolution).toBeNull();
    expect(decisionExtrasOf(read, 'missing', NO_NAMES)).toBeNull();
  });
});

describe('29.289 a settle is rung as a change', () => {
  it('29.289 between the read before a choice and the read after it, the Decision, the ticket closed Not taken and a ticket the loop reopened are all changed; a read where only the dates moved is not; control: the same read twice changes nothing', () => {
    const after = decisionRead();
    const before = {
      ...after,
      nodes: after.nodes.map((n) =>
        n.id === 'D' ? { ...n, outcome: null, passes: [] } : n.id === 'B' ? { ...n, resolution: null } : n.id === 'E' ? { ...n, round: 1 } : n,
      ),
    };
    expect(diffReads(before, after).changed.sort()).toEqual(['B', 'D', 'E']);
    expect(highlightIds(diffReads(before, after)).sort()).toEqual(['B', 'D', 'E']);
    expect(highlightIds(diffReads(after, after))).toEqual([]);
    const dated = { ...after, nodes: after.nodes.map((n) => ({ ...n, periods: [{ start: '2026-10-03', end: null, pass: 1 }] })) };
    expect(highlightIds(diffReads(after, dated))).toEqual([]);
  });
});
