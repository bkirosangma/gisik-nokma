// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { FlowEdge, FlowNode, PassRecord, SettlePlan, WorkflowDef } from '@gisik-nokma/domain';
import { blockedSentence, decideRefusal, finishQuestion, finishRefusal, movesOf, NOTHING_MOVES, passAndRevision, previewOf, proposedNodes } from '../../src/flow/decide-preview.js';

const node = (id: string, over: Partial<FlowNode> = {}): FlowNode => ({
  id,
  typeId: 'task',
  stateId: 'todo',
  category: 'open',
  closed: false,
  trashed: false,
  draft: false,
  parentId: null,
  isDecision: false,
  outcome: null,
  passes: [],
  notTaken: null,
  waitForAll: false,
  started: false,
  rounds: 1,
  periods: [],
  explicitStart: null,
  explicitDue: null,
  estimate: null,
  reworkEstimate: null,
  initialStateId: 'todo',
  firstTerminalStateId: 'done',
  ...over,
});
const edge = (sourceId: string, targetId: string, label: string | null = null): FlowEdge => ({ sourceId, targetId, label });
const D = node('D', { typeId: 'decision', isDecision: true });
const EDGES = [edge('A', 'D'), edge('D', 'B', 'Yes'), edge('D', 'C', 'No'), edge('D', 'A', 'Needs rework')];

describe('the Decide door\'s pure half (spec PS-6, DC-4)', () => {
  it('29.276 a plan is named only for tickets the viewer can see; a hidden move is a flag, never a name or a count; control: the owner sees all', () => {
    const plan: SettlePlan = {
      steps: [
        { kind: 'not-taken-transition', ticketId: 'C', toStateId: 'done' },
        { kind: 'not-taken-close', ticketId: 'C' },
        { kind: 'not-taken-transition', ticketId: 'X', toStateId: 'done' },
        { kind: 'not-taken-close', ticketId: 'X' },
      ],
      blocked: null,
      started: ['C', 'X'],
      touchesOthers: true,
    };
    const member = previewOf(plan, new Set(['A', 'C', 'D']));
    expect(member).toEqual({ moves: [{ ticketId: 'C', kind: 'not-taken' }], hiddenMoves: true, started: ['C'], blocked: null });
    expect(JSON.stringify(member)).not.toContain('"X"');
    const owner = previewOf(plan, new Set(['A', 'C', 'D', 'X']));
    expect(owner.moves.map((m) => m.ticketId)).toEqual(['C', 'X']);
    expect(owner.hiddenMoves).toBe(false);
  });

  it('29.276 a loop plan reads as Reopened to To do for the loop\'s ticket and back to Backlog for the rest; a lone reopen still counts; a blocked move names its ticket only when visible', () => {
    const loop: SettlePlan = {
      steps: [
        { kind: 'reopen', ticketId: 'A' },
        { kind: 'to-initial', ticketId: 'A', toStateId: 'todo' },
        { kind: 'reopen', ticketId: 'D' },
        { kind: 'to-backlog', ticketId: 'D', toStateId: 'backlog' },
        { kind: 'to-backlog', ticketId: 'M', toStateId: 'backlog' },
      ],
      blocked: null,
      started: [],
      touchesOthers: false,
    };
    expect(movesOf(loop)).toEqual([
      { ticketId: 'A', kind: 'reopen' },
      { ticketId: 'D', kind: 'backlog' },
      { ticketId: 'M', kind: 'backlog' },
    ]);
    expect(movesOf({ ...loop, steps: [{ kind: 'reopen', ticketId: 'Q' }] })).toEqual([{ ticketId: 'Q', kind: 'reopen' }]);
    const blocked: SettlePlan = { steps: [], blocked: { ticketId: 'X', reason: 'child-open' }, started: [], touchesOthers: false };
    expect(previewOf(blocked, new Set(['X'])).blocked).toEqual({ ticketId: 'X', reason: 'child-open', sentence: 'This choice cannot be applied: child-open.' });
    expect(previewOf(blocked, new Set(['A'])).blocked).toEqual({ ticketId: null, reason: 'child-open', sentence: 'This choice cannot be applied: a step you cannot see is blocking it.' });
    expect(blockedSentence('child-open')).toBe('This choice cannot be applied: child-open.'); // T16's words (Step 4 pins them equal to the 422)
    expect(previewOf({ ...blocked, blocked: null }, new Set()).blocked).toBeNull();
  });

  it('29.276 the plan is computed on the Decision as it would be once finished; clearing keeps its state; control: other nodes are untouched', () => {
    const nodes = [node('A'), D, node('B')];
    const yes = proposedNodes(nodes, 'D', 'Yes');
    expect(yes.find((n) => n.id === 'D')).toMatchObject({ outcome: 'Yes', category: 'terminal', closed: true });
    expect(yes.find((n) => n.id === 'A')).toBe(nodes[0]);
    const cleared = proposedNodes([{ ...D, outcome: 'Yes', category: 'terminal', closed: true }], 'D', null);
    expect(cleared[0]).toMatchObject({ outcome: null, category: 'terminal', closed: true });
    // clearing an UNFINISHED Decision (record only) keeps it unfinished: the leg above cannot tell "keep" from "force terminal"
    expect(proposedNodes([{ ...D, outcome: 'Yes' }], 'D', null)[0]).toMatchObject({ outcome: null, category: 'open', closed: false });
  });

  it('29.276 the refusals use the engine\'s rule ids and say why: not a decision, stale from, unknown outcome naming the labels, same outcome; control: a new label passes (any case, any spacing)', () => {
    // the engine's own sentences (Part 2 T5's `REFUSALS` and builders), typed out here so a drift in either is red (planner ruling 2026-10-04: T11-Q2)
    expect(decideRefusal(node('T'), EDGES, { outcome: 'Yes' })).toEqual({ status: 422, rule: 'decision.not-a-decision', reason: 'This ticket is not a Decision, so it has no outcome to choose.' });
    expect(decideRefusal(D, EDGES, { outcome: 'Maybe' })).toEqual({ status: 422, rule: 'decision.unknown-outcome', reason: '"Maybe" is not one of this decision\'s outcomes: "Yes", "No", "Needs rework".' });
    expect(decideRefusal(D, [], { outcome: 'Yes' })).toEqual({ status: 422, rule: 'decision.unknown-outcome', reason: 'This decision has no outcomes yet. Link it to the next steps, with a label on each, first.' });
    expect(decideRefusal({ ...D, outcome: 'Yes' }, EDGES, { outcome: ' yes ', from: 'Yes' })).toEqual({ status: 422, rule: 'decision.same-outcome', reason: 'The decision is already Yes.' }); // `from: 'Yes'` (planner ruling 2026-10-04: T11-Q1)
    expect(decideRefusal({ ...D, outcome: 'Yes' }, EDGES, { outcome: 'No', from: 'No' })).toEqual({ status: 409, rule: 'decision.stale-from', reason: 'The decision changed to Yes since you looked.' });
    expect(decideRefusal({ ...D, outcome: null }, EDGES, { outcome: 'Yes', from: 'Yes' })).toEqual({ status: 409, rule: 'decision.stale-from', reason: 'The decision was cleared since you looked.' });
    // an ABSENT `from` is "no outcome seen" (DC-4), so it is stale against a recorded outcome, as the engine judges it (planner ruling 2026-10-04: T11-Q1)
    expect(decideRefusal({ ...D, outcome: 'Yes' }, EDGES, { outcome: 'No' })).toEqual({ status: 409, rule: 'decision.stale-from', reason: 'The decision changed to Yes since you looked.' });
    expect(decideRefusal(D, EDGES, { outcome: '  no  ' })).toBeNull();
    expect(decideRefusal({ ...D, outcome: 'Yes' }, EDGES, { outcome: 'No', from: 'Yes' })).toBeNull();
    // clearing: nothing to clear is the same outcome; a stale `from` still wins over it
    expect(decideRefusal(D, EDGES, { outcome: null })).toEqual({ status: 422, rule: 'decision.same-outcome', reason: 'There is no decision to clear.' }); // absent `from` on an undecided Decision is not stale (control for the leg above)
    expect(decideRefusal(D, EDGES, { outcome: null, from: 'Yes' })).toMatchObject({ status: 409, rule: 'decision.stale-from' }); // stale beats same-outcome
    expect(decideRefusal({ ...D, outcome: 'Yes' }, EDGES, { outcome: 'Maybe', from: 'No' })).toMatchObject({ status: 409, rule: 'decision.stale-from' }); // stale beats unknown
    expect(decideRefusal({ ...D, outcome: 'Yes' }, EDGES, { outcome: null, from: 'Yes' })).toBeNull(); // control: a clear with the outcome the sender saw
    // record only (D-W3-53): nothing closes, so a close list is refused; control: the same list without `finishStateId: null` passes
    expect(decideRefusal(D, EDGES, { outcome: 'Yes', finishStateId: null, closeStarted: ['C'] })).toEqual({ status: 422, rule: 'decision.bad-close-started', reason: 'Nothing is closed when the decision is only recorded.' });
    expect(decideRefusal(D, EDGES, { outcome: 'Yes', closeStarted: ['C'] })).toBeNull();
    expect(decideRefusal({ ...D, category: 'terminal', closed: true, outcome: 'No' }, EDGES, { outcome: 'Yes', from: 'No', finishStateId: null, closeStarted: ['C'] })).toBeNull(); // finished: ignored (`from: 'No'`: an absent one is now stale, planner ruling 2026-10-04: T11-Q1)
  });

  it('29.277 record only moves nothing; a named finish state must be terminal and reachable; control: the first terminal state still works', () => {
    expect(NOTHING_MOVES).toEqual({ moves: [], hiddenMoves: false, started: [], blocked: null });
    const WF: WorkflowDef = {
      id: 'wf', version: 1, name: 'Decide', initialStateId: 'todo',
      states: [{ id: 'todo', name: 'To do', category: 'open' }, { id: 'done', name: 'Done', category: 'terminal' }, { id: 'dropped', name: 'Dropped', category: 'terminal' }, { id: 'archived', name: 'Archived', category: 'terminal' }],
      transitions: [{ from: 'todo', to: 'done', rules: [] }, { from: '*', to: 'dropped', rules: [] }],
    };
    expect(finishRefusal(WF, 'todo', 'done')).toBeNull();
    expect(finishRefusal(WF, 'todo', 'dropped')).toBeNull(); // a `*` transition reaches it
    expect(finishRefusal(WF, 'todo', 'archived')).toEqual({ status: 422, rule: 'decision.bad-finish-state', reason: 'This decision cannot move to Archived from where it is.' });
    expect(finishRefusal(WF, 'todo', 'todo')).toMatchObject({ rule: 'decision.bad-finish-state', reason: "Choose a finished state of this decision's workflow." });
    expect(finishRefusal(WF, 'todo', 'nowhere')).toMatchObject({ rule: 'decision.bad-finish-state' });
  });

  it('29.277 the dry run owes a finishing question only when the default finishing move is unreachable: the finished states that ARE reachable, possibly none; control: a reachable default asks nothing', () => {
    const kanban: WorkflowDef = {
      id: 'wf', version: 1, name: 'Simple kanban', initialStateId: 'todo',
      states: [{ id: 'todo', name: 'To do', category: 'open' }, { id: 'doing', name: 'Doing', category: 'active' }, { id: 'done', name: 'Done', category: 'terminal' }, { id: 'dropped', name: 'Dropped', category: 'terminal' }],
      transitions: [{ from: 'todo', to: 'doing', rules: [] }, { from: 'doing', to: 'done', rules: [] }, { from: 'todo', to: 'dropped', rules: [] }],
    };
    expect(finishQuestion(kanban, 'todo', 'done')).toEqual({ options: [{ id: 'dropped', name: 'Dropped' }] });
    expect(finishQuestion(kanban, 'doing', 'done')).toBeNull();
    expect(finishQuestion({ ...kanban, transitions: kanban.transitions.filter((t) => t.to !== 'dropped') }, 'todo', 'done')).toEqual({ options: [] });
    expect(finishQuestion(kanban, 'todo', null)).toEqual({ options: [{ id: 'dropped', name: 'Dropped' }] }); // no first terminal state at all
    expect(finishQuestion({ ...kanban, transitions: [{ from: '*', to: 'done', rules: [] }] }, 'todo', 'done')).toBeNull(); // a `*` edge reaches it
  });

  it('29.277 the write names its pass and the revision it made, read from the folded passes; a first choice and a new pass are not revisions', () => {
    const at = '2026-10-03T09:00:00.000Z';
    const one: PassRecord = { pass: 1, outcome: 'Yes', by: 'u', at, revisions: [] };
    expect(passAndRevision([], [one])).toEqual({ pass: 1, revised: null });
    const revisedOne: PassRecord = { ...one, outcome: 'No', revisions: [{ from: 'Yes', to: 'No', by: 'u', at }] };
    expect(passAndRevision([one], [revisedOne])).toEqual({ pass: 1, revised: { from: 'Yes', to: 'No' } });
    const two: PassRecord = { pass: 2, outcome: 'Yes', by: 'u', at, revisions: [] };
    expect(passAndRevision([revisedOne], [revisedOne, two])).toEqual({ pass: 2, revised: null }); // control: a new pass after a loop
    const cleared: PassRecord = { ...revisedOne, outcome: null, revisions: [...revisedOne.revisions, { from: 'No', to: null, by: 'u', at }] };
    expect(passAndRevision([revisedOne], [cleared])).toEqual({ pass: 1, revised: { from: 'No', to: null } });
    expect(passAndRevision([revisedOne], [revisedOne])).toEqual({ pass: 1, revised: null }); // control: a list that did not grow is no revision
  });
});
