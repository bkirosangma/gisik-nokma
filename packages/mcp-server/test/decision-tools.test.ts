import { describe, expect, it } from 'vitest';
import { HttpError } from '../src/http-client.js';
import { planTickets, previewSentence, toDecidePlan } from '../src/tools/decision.js';
import { flowTools } from '../src/tools/flow-tools.js';
import { WS, detail, fakeFlow, flowNode, flowWire, ulid } from './fixtures/flow-fixtures.js';

const D = ulid('DEC');
const S1 = ulid('ST1'); // a started step on the branch being left
const T1 = ulid('TK1');
const T2 = ulid('TK2');
const tw = `/v1/workspaces/${WS}/tickets`;
const DECIDE = `${tw}/${D}/decide`;
const FLOW = flowWire([
  // distinct titles: flowNode's default `Ticket ${id.slice(-3)}` is 'Ticket 000' for every ulid() id, so a title taken from the wrong node would pass
  flowNode(D, { key: 'GN-145', kind: 'decision', title: 'Client decides' }), flowNode(T1, { key: 'GN-143', title: 'Pitch' }),
  flowNode(S1, { key: 'GN-146', title: 'Draft deck' }), flowNode(T2, { key: 'GN-147', title: 'Rework' }),
]);
const moved = (id: string, key: string) => ({ id, key, title: `Title ${key}` });
const EMPTY = { reopened: [], backToBacklog: [], closedNotTaken: [], startedTickets: [], hiddenMoves: false };
type Kind = 'reopen' | 'backlog' | 'not-taken';
type Blocked = { ticketId: string | null; reason: string; sentence: string };
const plan = (moves: Array<[string, Kind]> = [], extra: { hiddenMoves?: boolean; started?: string[]; blocked?: Blocked | null } = {}) =>
  ({ plan: { moves: moves.map(([ticketId, kind]) => ({ ticketId, kind })), hiddenMoves: false, started: [], blocked: null, ...extra } });
/** The door's write answer (Part 3 T11, ruling P2): what it filed, the pass and the revision. */
const filed = (types: string[] = ['ticket.decided', 'ticket.transitioned'], pass = 1, revised: { from: string | null; to: string | null } | null = null) => ({ filed: types, pass, revised });
const isDry = (b: unknown) => (b as { dryRun?: boolean }).dryRun === true;
/** The Decision's workflow (the `list_workflows` read): todo → doing → each terminal. Spec §14 :795 counts terminal states one declared edge from the current state (planner ruling 2026-10-04). */
const WF = `/v1/workspaces/${WS}/workflows/wf`;
const wf = (terminals: Array<[string, string]> = [['done', 'Done']]) => ({ workspaceId: WS, workflow: {
  id: 'wf', version: 1, name: 'Decision flow', initialStateId: 'todo',
  states: [{ id: 'todo', name: 'To do', category: 'open' }, { id: 'doing', name: 'Doing', category: 'active' }, ...terminals.map(([id, name]) => ({ id, name, category: 'terminal' }))],
  transitions: [{ from: 'todo', to: 'doing', rules: [] }, ...terminals.map(([id]) => ({ from: 'doing', to: id, rules: [] }))],
} });
const decisionDetail = (over: { stateId?: string; stateCategory?: string; outcome?: string | null } = {}) =>
  detail({ key: 'GN-145', typeId: 'decision', stateId: over.stateId ?? 'doing', stateCategory: over.stateCategory ?? 'active', outcome: over.outcome ?? null });
/** The detail read answers `detail`; the door answers `posts`. No event batch is ever expected (every choice goes through the door). */
const build = (opts: { detail?: unknown; posts?: (body: unknown) => unknown; workflow?: unknown } = {}) =>
  fakeFlow(
    { [`${tw}/${D}`]: opts.detail ?? decisionDetail(), [`${tw}/${D}/flow`]: FLOW, [WF]: opts.workflow ?? wf() },
    { posts: { [DECIDE]: opts.posts ?? ((body: unknown) => (isDry(body) ? plan() : filed())) } },
  );
const run = (f: ReturnType<typeof fakeFlow>, args: Record<string, unknown>) =>
  flowTools(f.session).find((t) => t.name === 'resolve_decision')!.handler({ workspaceId: WS, ticketId: D, outcome: 'Yes', ...args }) as Promise<Record<string, any>>;
const bodies = (f: ReturnType<typeof fakeFlow>) => f.posts.map((p) => p.body as Record<string, unknown>);
const detailReads = (f: ReturnType<typeof fakeFlow>) => f.gets.filter((p) => p === `${tw}/${D}`).length;
const refuse = (status: number, rule: string, reason: string) => () => { throw new HttpError(status, { rule, reason }); };

describe('29.384 every choice goes through the Decide door; close picks finishStateId', () => {
  it('29.384 close (the default) sends the one reachable terminal state and the door finishes; close: false sends finishStateId null on both requests and nothing finishes', async () => {
    const one = build();
    const out = await run(one, {});
    expect(bodies(one).map((b) => b['dryRun'])).toEqual([true, undefined]); // the dry run, then the write
    expect(bodies(one).map((b) => b['finishStateId'])).toEqual(['done', 'done']); // the ONE terminal state reachable from doing, on both requests (planner ruling 2026-10-04)
    expect(one.batches).toEqual([]); // never the event door
    expect(out['finish']).toEqual({ closed: true });
    expect(out['filed']).toEqual(['ticket.decided', 'ticket.transitioned']);

    const keep = build({ posts: (b) => (isDry(b) ? plan() : filed(['ticket.decided'])) });
    expect((await run(keep, { close: false }))['finish']).toEqual({ closed: false, why: 'close-not-requested' });
    expect(bodies(keep).map((b) => [b['dryRun'], b['finishStateId']])).toEqual([[true, null], [undefined, null]]); // record only, on both requests
    expect(keep.batches).toEqual([]);
  });

  it('29.384 none or several reachable terminal states: the outcome is recorded only and the answer names the candidates (the assistant can call transition_ticket)', async () => {
    // (planner ruling 2026-10-04): spec §14 :795 "if none or several, it records the outcome only and answers with the candidate states"; :886 "one, none and several"
    const none = build({ detail: decisionDetail({ stateId: 'todo', stateCategory: 'open' }), posts: (b) => (isDry(b) ? plan() : filed(['ticket.decided'])) });
    const n = await run(none, {});
    expect(n).toMatchObject({ filed: ['ticket.decided'], cascade: 'none', finish: { closed: false, why: 'no-terminal-state-reachable', candidates: [] } });
    expect(bodies(none).map((b) => b['finishStateId'])).toEqual([null, null]); // todo has no declared edge into done: record only, on both requests
    const two = build({ workflow: wf([['done', 'Done'], ['dropped', 'Dropped']]), posts: (b) => (isDry(b) ? plan() : filed(['ticket.decided'])) });
    expect(await run(two, {})).toMatchObject({ filed: ['ticket.decided'], finish: { closed: false, why: 'several-terminal-states', candidates: [{ id: 'done', name: 'Done' }, { id: 'dropped', name: 'Dropped' }] } });
    expect(bodies(two).map((b) => b['finishStateId'])).toEqual([null, null]); // the tool never picks one of several
    // control: one reachable terminal state (the default workflow) is sent, so the null above is the count's doing
    const one = build();
    await run(one, {});
    expect(bodies(one).map((b) => b['finishStateId'])).toEqual(['done', 'done']);
  });

  it('29.384 a clear and an already finished Decision go through the door, which does not finish them', async () => {
    const clear = build({ detail: decisionDetail({ outcome: 'Yes' }), posts: (b) => (isDry(b) ? plan() : filed(['ticket.decided'], 1, { from: 'Yes', to: null })) });
    expect((await run(clear, { outcome: null }))['finish']).toEqual({ closed: false, why: 'outcome-cleared' });
    expect(bodies(clear).map((b) => [b['outcome'], b['from']])).toEqual([[null, 'Yes'], [null, 'Yes']]); // both requests sent, each a clear from the read outcome
    expect(clear.batches).toEqual([]);
    const finished = build({ detail: decisionDetail({ stateId: 'done', stateCategory: 'terminal', outcome: 'No' }), posts: (b) => (isDry(b) ? plan() : filed(['ticket.decided'], 1, { from: 'No', to: 'Yes' })) });
    expect((await run(finished, { outcome: 'Yes' }))['finish']).toEqual({ closed: false, why: 'already-finished' });
    expect(bodies(finished)).toHaveLength(2);
  });

  it('29.384 a draft cannot be decided; nothing is sent', async () => {
    const f = build({ detail: detail({ key: null, draft: true, typeId: 'decision' }) });
    await expect(run(f, {})).rejects.toThrow('a draft cannot be decided: publish it first');
    expect(f.posts).toEqual([]);
    expect(f.batches).toEqual([]);
  });
});

describe('29.385 the pass, the revision, the stale guard', () => {
  it('29.385 sends the current outcome as from on every request; pass and revised are the write\'s own answer, never re-read', async () => {
    const first = build();
    expect(await run(first, {})).toMatchObject({ pass: 1, revised: null, cascade: 'none' });
    expect(bodies(first).map((b) => b['from'])).toEqual([null, null]); // no outcome yet: a new pass
    expect(detailReads(first)).toBe(1); // read once, before the request; never after the write

    const finished = { stateId: 'done', stateCategory: 'terminal', outcome: 'Yes' };
    const revise = build({ detail: decisionDetail(finished), posts: (b) => (isDry(b) ? plan() : filed(['ticket.decided'], 1, { from: 'Yes', to: 'No' })) });
    const out = await run(revise, { outcome: 'No' });
    expect(bodies(revise).map((b) => [b['outcome'], b['from']])).toEqual([['No', 'Yes'], ['No', 'Yes']]);
    expect(out).toMatchObject({ filed: ['ticket.decided'], pass: 1, revised: { from: 'Yes', to: 'No' }, cascade: 'none' });

    // the server's answer is the answer even when the request looks like a revision: a re-run loop released the outcome into pass 2
    const rerun = build({ detail: decisionDetail(finished), posts: (b) => (isDry(b) ? plan() : filed(['ticket.decided'], 2, null)) });
    expect(await run(rerun, { outcome: 'No' })).toMatchObject({ pass: 2, revised: null });

    const alone = build({ detail: decisionDetail({ outcome: 'Yes' }), posts: (b) => (isDry(b) ? plan() : filed(['ticket.decided'], 1, { from: 'Yes', to: 'No' })) });
    expect(await run(alone, { outcome: 'No', close: false })).toMatchObject({ pass: 1, revised: { from: 'Yes', to: 'No' } });
    expect(bodies(alone).map((b) => [b['from'], b['finishStateId']])).toEqual([['Yes', null], ['Yes', null]]);
  });

  it('29.385 a write answer without pass is a named failure, not a guess', async () => {
    const f = build({ posts: (b) => (isDry(b) ? plan() : { filed: ['ticket.decided'] }) });
    await expect(run(f, {})).rejects.toThrow(/pass/);
  });

  it('29.385 a stale from, an unknown outcome, the same outcome and a non-Decision are the server\'s words, and no write follows the refusal', async () => {
    // the door's own stale guard: it refuses any `from` that is not the outcome it holds (`current`), and accepts the right one
    const guarded = (current: string | null) => (b: unknown) => {
      if (((b as { from?: string | null }).from ?? null) !== current) refuse(409, 'decision.stale-from', `The decision changed to ${current} since you looked.`)();
      return isDry(b) ? plan() : filed(['ticket.decided'], 1, { from: current, to: 'No' });
    };
    const stale = build({ detail: decisionDetail({ outcome: 'Yes' }), posts: guarded('Maybe') });
    await expect(run(stale, { outcome: null })).rejects.toThrow('refused by decision.stale-from: The decision changed to Maybe since you looked.');
    expect(bodies(stale)).toHaveLength(1); // only the dry run; the write never followed
    const staleKeep = build({ detail: decisionDetail({ outcome: 'Yes' }), posts: guarded('No') });
    await expect(run(staleKeep, { outcome: 'Maybe', close: false })).rejects.toThrow('refused by decision.stale-from: The decision changed to No since you looked.');
    const unknown = build({ posts: refuse(422, 'decision.unknown-outcome', 'Choose one of: Yes, No.') });
    await expect(run(unknown, { outcome: 'Perhaps' })).rejects.toThrow('refused by decision.unknown-outcome: Choose one of: Yes, No.');
    const same = build({ detail: decisionDetail({ stateId: 'done', stateCategory: 'terminal', outcome: 'Yes' }), posts: refuse(422, 'decision.same-outcome', 'That is already the outcome.') });
    await expect(run(same, { outcome: 'Yes' })).rejects.toThrow('refused by decision.same-outcome: That is already the outcome.');
    const notDecision = build({ detail: detail({ key: 'GN-2', typeId: 'task', stateId: 'doing', stateCategory: 'active' }), posts: refuse(422, 'decision.not-a-decision', 'Only a decision can be given an outcome.') });
    await expect(run(notDecision, {})).rejects.toThrow('refused by decision.not-a-decision: Only a decision can be given an outcome.');
    const control = build({ detail: decisionDetail({ stateId: 'done', stateCategory: 'terminal', outcome: 'Yes' }), posts: guarded('Yes') });
    await expect(run(control, { outcome: 'No' })).resolves.toMatchObject({ filed: ['ticket.decided'] }); // control: the right from (the outcome read) passes the same guard
    expect(bodies(control)).toHaveLength(2);
  });

  it('29.385 a 404 on the Decision or on its door is the one-sentence not-found', async () => {
    await expect(run(fakeFlow({}, { posts: {} }), {})).rejects.toThrow('ticket not found or not visible to you');
    const gone = build({ posts: () => { throw new HttpError(404, { error: 'not_found' }); } });
    await expect(run(gone, {})).rejects.toThrow('ticket not found or not visible to you');
  });
});

describe('29.386 the preview and the write', () => {
  const effects = plan([[T2, 'not-taken'], [T1, 'reopen']], { started: [S1] });
  const withEffects = (more: Record<string, unknown> = {}) => build({ posts: (b) => (isDry(b) ? { plan: { ...effects.plan, ...more } } : filed()) });

  it('29.386 toDecidePlan names the door\'s moves through the caller\'s flow', () => {
    expect(toDecidePlan(effects.plan, FLOW.nodes)).toEqual({
      reopened: [{ id: T1, key: 'GN-143', title: FLOW.nodes[1]!.title }], backToBacklog: [], closedNotTaken: [{ id: T2, key: 'GN-147', title: FLOW.nodes[3]!.title }],
      startedTickets: [{ id: S1, key: 'GN-146', title: FLOW.nodes[2]!.title }], hiddenMoves: false,
    });
    expect(toDecidePlan(plan([[T1, 'backlog']]).plan, []).backToBacklog).toEqual([{ id: T1, key: null, title: T1 }]); // a ticket the flow read did not list keeps its id
  });

  it('29.386 a plan with effects and no confirm_name is a preview and writes nothing; a lower-cased key is still a preview', async () => {
    const f = withEffects();
    const out = await run(f, {});
    expect(out).toMatchObject({
      preview: true, nothingChanged: true, confirm: 'confirm_name must be "GN-145"',
      counts: { reopened: 1, backToBacklog: 0, closedNotTaken: 1 },
      tickets: [{ key: 'GN-143', move: 'reopened' }, { key: 'GN-147', move: 'closed-not-taken' }],
      startedTickets: [{ id: S1, key: 'GN-146' }], hiddenMoves: false,
    });
    expect(out['wouldChange']).toContain('reopens GN-143');
    expect(out['wouldChange']).toContain('closes GN-147 as Not taken');
    // the whole sentence: the lead follows from === null ("Choosing", not "Changing"), and one started step is singular
    expect(out['wouldChange']).toBe('Choosing "Yes" reopens GN-143 and closes GN-147 as Not taken. 1 started step on the branch being left keeps going unless you name it in closeStarted.');
    expect(bodies(f).map((b) => b['dryRun'])).toEqual([true]); // the recorded requests: the preview sent no write
    expect(f.batches).toEqual([]);
    const exact = withEffects();
    await run(exact, { confirm_name: 'GN-145' });
    expect(bodies(exact).map((b) => b['dryRun'])).toEqual([true, undefined]); // control: the same matcher sees the write when the exact key is given
    const lower = withEffects();
    expect((await run(lower, { confirm_name: 'gn-145' }))['preview']).toBe(true);
    expect(bodies(lower).map((b) => b['dryRun'])).toEqual([true]);
  });

  it('29.386 the exact key writes once, closeStarted rides both requests; a plan with no effects writes at once', async () => {
    const f = withEffects();
    const out = await run(f, { confirm_name: 'GN-145', closeStarted: [S1] });
    expect(bodies(f).map((b) => [b['dryRun'], b['closeStarted']])).toEqual([[true, [S1]], [undefined, [S1]]]);
    expect(out).toMatchObject({ filed: ['ticket.decided', 'ticket.transitioned'], cascade: 'pending' });
    expect(out).not.toHaveProperty('preview');
    const quiet = build();
    const q = await run(quiet, {}); // no confirm_name: nothing moves
    expect(bodies(quiet).map((b) => b['dryRun'])).toEqual([true, undefined]);
    expect(q['cascade']).toBe('none');
    const hidden = withEffects({ moves: [], started: [], hiddenMoves: true });
    const h = await run(hidden, {});
    expect(h['preview']).toBe(true); // moves the caller cannot see still need the key
    expect(h['wouldChange']).toContain("Some steps you can't see will also move.");
  });

  it('29.386 a blocked plan is refused before any write with the engine\'s own sentence; the write\'s own refusals are the server\'s words', async () => {
    const blockedBy = (blocked: Blocked) => build({ posts: () => plan([[T2, 'not-taken']], { blocked }) });
    const named = blockedBy({ ticketId: T2, reason: 'child-open', sentence: 'GN-147 has an open child ticket.' });
    await expect(run(named, { confirm_name: 'GN-145' })).rejects.toThrow(/^refused by decision\.cascade-blocked: GN-147 has an open child ticket\.$/); // the sentence verbatim, nothing of the tool's
    expect(bodies(named)).toHaveLength(1);
    const hidden = blockedBy({ ticketId: null, reason: 'child-open', sentence: "A step you can't see has an open child ticket." });
    await expect(run(hidden, { confirm_name: 'GN-145' })).rejects.toThrow(/^refused by decision\.cascade-blocked: A step you can't see has an open child ticket\.$/);
    const raced = build({ posts: (b) => (isDry(b) ? plan() : refuse(422, 'decision.cascade-blocked', 'GN-147 has an open child.')()) });
    await expect(run(raced, {})).rejects.toThrow('refused by decision.cascade-blocked: GN-147 has an open child.');
    const badStarted = build({ posts: (b) => (isDry(b) ? plan() : refuse(422, 'decision.bad-close-started', 'GN-146 is not a started step on the branch being left.')()) });
    await expect(run(badStarted, { closeStarted: [S1] })).rejects.toThrow('refused by decision.bad-close-started: GN-146 is not a started step on the branch being left.');
  });

  it('29.386 previewSentence and planTickets', () => {
    const p = { ...EMPTY, reopened: [moved(T1, 'GN-143')], backToBacklog: [moved(S1, 'GN-144'), moved(T2, 'GN-145')], closedNotTaken: [] };
    expect(previewSentence(p, { outcome: 'Needs rework', revised: false })).toBe('Choosing "Needs rework" reopens GN-143 and puts GN-144, GN-145 back in Backlog.');
    expect(previewSentence({ ...EMPTY, closedNotTaken: [moved(T2, 'GN-147')] }, { outcome: null, revised: false })).toBe('Clearing the decision closes GN-147 as Not taken.');
    expect(previewSentence({ ...EMPTY, closedNotTaken: [moved(T2, 'GN-147')], startedTickets: [moved(S1, 'GN-146'), moved(T1, 'GN-148')] }, { outcome: 'No', revised: true }))
      .toBe('Changing the decision to "No" closes GN-147 as Not taken. 2 started steps on the branch being left keep going unless you name them in closeStarted.');
    expect(planTickets(p).map((t) => [t.key, t.move])).toEqual([['GN-143', 'reopened'], ['GN-144', 'back-to-backlog'], ['GN-145', 'back-to-backlog']]);
  });
});
