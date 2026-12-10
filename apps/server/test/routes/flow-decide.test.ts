// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DECISION_TYPE_ID, newUlid, SYSTEM_ACTOR_FLOW, type LedgerEvent } from '@gisik-nokma/domain';
import { UNAUTHENTICATED_BODY } from '../../src/auth/require-session.js';
import { applyCommitted, makeCommitted } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { buildReadTestApp, type ReadRole, type ReadWorld } from '../helpers/read-app.js';

let db: TestDatabase;
let read: ReadWorld;
let ownerMcp: string; // the owner's MCP token: the same person through the assistant's door

// Flow 1 (the dry runs and the plain decide): A > D (Yes > B, No > C), C > X (X is hidden from the member), B > E, X > E.
const one = { a: newUlid(), d: newUlid(), b: newUlid(), c: newUlid(), x: newUlid(), e: newUlid() };
// Flow 2 (a Decision with nothing started, for the write): D2 (Yes > P, No > Q).
const two = { d: newUlid(), p: newUlid(), q: newUlid() };
// Flow 3 (a started ticket on the branch not taken): D3 (Yes > P3, No > Q3), Q3 already Doing.
const three = { d: newUlid(), p: newUlid(), q: newUlid() };
// Flow 4 (a blocker): D4 (Yes > P4, No > EPIC, P4 > K); EPIC has a child K that is Doing and on the live branch, so closing EPIC as Not taken is refused by the parent rule (the planner sees a child only when it is a node of the flow).
const four = { d: newUlid(), p: newUlid(), epic: newUlid(), k: newUlid() };
// Flow 5 (record only, D-W3-53): D5 (Yes > P5, No > Q5); and flow 6 (a named finish state): D6 (Yes > P6, No > Q6).
const five = { d: newUlid(), p: newUlid(), q: newUlid() };
const six = { d: newUlid(), p: newUlid(), q: newUlid() };
const outside = newUlid(); // a task in no flow

const ACTIVE = 'doing'; // the seeded workflow's started state (`read-scenario.ts:160`)

const url = (ticketId: string) => `/v1/workspaces/${read.world.workspaceId}/tickets/${ticketId}/decide`;
const post = (role: ReadRole | null, ticketId: string, payload: unknown) =>
  read.app.inject({ method: 'POST', url: url(ticketId), ...(role === null ? {} : { headers: read.authOf(role) }), payload: payload as never });
// The CALLER's ledger: the settler is wired (planner ruling 2026-10-04: T11-Q3) and files its cascades after the commit, on its own
// clock, under the flow actor; counting those here would race. What the settler files is read on its own (`flowEventsOn`).
const ledger = async (): Promise<number> =>
  (await db.pool.query<{ n: number }>('SELECT count(*)::int AS n FROM events WHERE workspace_id = $1 AND actor_id <> $2', [read.world.workspaceId, SYSTEM_ACTOR_FLOW])).rows[0]!.n;
const flowEventsOn = async (ticketId: string): Promise<number> =>
  (await db.pool.query<{ n: number }>('SELECT count(*)::int AS n FROM events WHERE entity_id = $1 AND actor_id = $2', [ticketId, SYSTEM_ACTOR_FLOW])).rows[0]!.n;

const decidedCount = async (ticketId: string): Promise<number> =>
  (await db.pool.query<{ n: number }>("SELECT count(*)::int AS n FROM events WHERE entity_id = $1 AND type = 'ticket.decided'", [ticketId])).rows[0]!.n;

/** An MCP token for a signed-in person, minted through the real device flow (`workspace-founding-origin.test.ts:42-61`). */
async function mintMcpToken(sessionToken: string): Promise<string> {
  const minted = (await read.app.inject({ method: 'POST', url: '/v1/mcp/device/code', payload: {} })).json() as { deviceCode: string; userCode: string };
  const approved = await read.app.inject({ method: 'POST', url: '/v1/mcp/device/approve', headers: { authorization: `Bearer ${sessionToken}` }, payload: { userCode: minted.userCode } });
  expect(approved.statusCode).toBe(200);
  const issued = (await read.app.inject({ method: 'POST', url: '/v1/mcp/device/token', payload: { deviceCode: minted.deviceCode } })).json() as { status: string; token: string };
  expect(issued.status).toBe('issued');
  return issued.token;
}

beforeAll(async () => {
  db = await createTestDatabase();
  read = await buildReadTestApp(db, { settler: true }); // Part 2 T16's settler on `serverAtomic`, as `src/index.ts` wires it (planner ruling 2026-10-04: T11-Q3)
  ownerMcp = await mintMcpToken(read.tokens.owner); // before any `ledger()` baseline; if the frozen clock refuses the device flow, REPORT it, never drop the mcp leg
  const ws = { workspaceId: read.world.workspaceId, actorId: read.world.owner };
  const create = (ticket: string, title: string, typeId = 'task', parentId: string | null = null): LedgerEvent =>
    makeCommitted({ ...ws, entity: { kind: 'ticket', id: ticket }, type: 'ticket.created', payload: { typeId, projectId: read.world.projectId, parentId, title } });
  const link = (from: string, to: string, label?: string): LedgerEvent =>
    makeCommitted({ ...ws, entity: { kind: 'ticket', id: from }, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: to, ...(label === undefined ? {} : { label }) } });
  await applyCommitted(db.pool, [
    // The Decision's own workflow (the shape of `read-scenario.ts:149-172`): `done` is the first-declared terminal state, `dropped` a second one.
    makeCommitted({
      ...ws,
      entity: { kind: 'workflow', id: 'wf-decide' },
      type: 'workflow.defined',
      payload: {
        id: 'wf-decide',
        version: 1,
        name: 'Deciding',
        initialStateId: 'todo',
        states: [
          { id: 'todo', name: 'To do', category: 'open' },
          { id: 'doing', name: 'Doing', category: 'active' },
          { id: 'done', name: 'Done', category: 'terminal' },
          { id: 'dropped', name: 'Dropped', category: 'terminal' },
        ],
        transitions: [
          { from: '*', to: 'todo', rules: [] },
          { from: '*', to: 'doing', rules: [] },
          { from: '*', to: 'done', rules: [] },
          { from: '*', to: 'dropped', rules: [] },
        ],
      },
    }),
    makeCommitted({ ...ws, entity: { kind: 'ticket-type', id: DECISION_TYPE_ID }, type: 'ticket-type.defined', payload: { id: DECISION_TYPE_ID, name: 'Decision', icon: 'help', rank: 3, workflowId: 'wf-decide', fields: [] } }),
    create(one.a, 'Draft the pitch'), create(one.d, 'Is the pitch approved', DECISION_TYPE_ID), create(one.b, 'Send to the client'), create(one.c, 'Shelve the pitch'), create(one.x, 'Salary review for the pitch team'), create(one.e, 'Close the file'),
    makeCommitted({ ...ws, entity: { kind: 'ticket', id: one.x }, type: 'visibility.set', payload: { ticketId: one.x, mode: 'explicit', userIds: [read.world.owner] } }),
    link(one.a, one.d), link(one.d, one.b, 'Yes'), link(one.d, one.c, 'No'), link(one.c, one.x), link(one.b, one.e), link(one.x, one.e),
    create(two.d, 'Which vendor', DECISION_TYPE_ID), create(two.p, 'Sign with Acme'), create(two.q, 'Sign with Beta'), link(two.d, two.p, 'Yes'), link(two.d, two.q, 'No'),
    create(three.d, 'Ship now', DECISION_TYPE_ID), create(three.p, 'Announce'), create(three.q, 'Hold the launch'),
    makeCommitted({ ...ws, entity: { kind: 'ticket', id: three.q }, type: 'ticket.transitioned', payload: { to: ACTIVE } }),
    link(three.d, three.p, 'Yes'), link(three.d, three.q, 'No'),
    create(four.d, 'Open the beta', DECISION_TYPE_ID), create(four.p, 'Wait a quarter'), create(four.epic, 'Beta programme', 'epic'), create(four.k, 'Recruit testers', 'task', four.epic),
    makeCommitted({ ...ws, entity: { kind: 'ticket', id: four.k }, type: 'ticket.transitioned', payload: { to: ACTIVE } }),
    link(four.d, four.p, 'Yes'), link(four.d, four.epic, 'No'), link(four.p, four.k), // K is on the flow through the live branch, so closing EPIC would leave its child open
    create(five.d, 'Pick a venue', DECISION_TYPE_ID), create(five.p, 'Book the hall'), create(five.q, 'Book the garden'), link(five.d, five.p, 'Yes'), link(five.d, five.q, 'No'),
    create(six.d, 'Pick a caterer', DECISION_TYPE_ID), create(six.p, 'Order from Lee'), create(six.q, 'Order from Ama'), link(six.d, six.p, 'Yes'), link(six.d, six.q, 'No'),
    create(outside, 'A task in no flow'),
  ]);
}, 60_000);
afterAll(async () => {
  await read.app.close();
  await db.drop();
});

describe('29.276 the dry run: what a choice would move, for this viewer', () => {
  it('29.276 a dry run names only tickets the caller can see and flags the rest; the owner sees both; nothing is written; control: the same call without a hidden ticket has no flag', async () => {
    const before = await ledger();
    const member = await post('member', one.d, { outcome: 'Yes', dryRun: true });
    expect(member.statusCode).toBe(200);
    const plan = member.json().plan;
    expect(plan.moves).toEqual([{ ticketId: one.c, kind: 'not-taken' }]);
    expect(plan.hiddenMoves).toBe(true);
    expect(plan.blocked).toBeNull();
    expect(member.body).not.toContain(one.x);
    // the whole answer: no count of hidden moves and no other member rides along (D-W3-43)
    expect(member.json()).toEqual({ plan: { moves: [{ ticketId: one.c, kind: 'not-taken' }], hiddenMoves: true, started: [], blocked: null } });
    const owner = (await post('owner', one.d, { outcome: 'Yes', dryRun: true })).json().plan;
    expect(owner.moves.map((m: { ticketId: string }) => m.ticketId).sort()).toEqual([one.c, one.x].sort());
    expect(owner.hiddenMoves).toBe(false);
    // control: a Decision whose branches hold nothing hidden
    expect((await post('member', two.d, { outcome: 'Yes', dryRun: true })).json().plan).toMatchObject({ moves: [{ ticketId: two.q, kind: 'not-taken' }], hiddenMoves: false });
    expect(await ledger()).toBe(before);
  });

  it('29.276 a dry run gives the engine\'s refusals in its words: stale from 409, an unknown outcome naming the labels, the same outcome, not a decision; nothing is written', async () => {
    const before = await ledger();
    const stale = await post('owner', one.d, { outcome: 'Yes', from: 'No', dryRun: true });
    expect(stale.statusCode).toBe(409);
    // the engine's own sentences, word for word (planner ruling 2026-10-04: T11-Q2); `staleFromRefusal(null)` reads "cleared" for any null outcome
    expect(stale.json()).toEqual({ rule: 'decision.stale-from', reason: 'The decision was cleared since you looked.' });
    const unknown = await post('owner', one.d, { outcome: 'Maybe', dryRun: true });
    expect(unknown.statusCode).toBe(422);
    expect(unknown.json().rule).toBe('decision.unknown-outcome');
    expect(unknown.json().reason).toMatch(/^"Maybe" is not one of this decision's outcomes: /); // the label order is the read's edge order, so each label is checked alone
    expect(unknown.json().reason).toMatch(/"Yes"/);
    expect(unknown.json().reason).toMatch(/"No"/);
    const notDecision = await post('owner', outside, { outcome: 'Yes', dryRun: true });
    expect(notDecision.statusCode).toBe(422);
    expect(notDecision.json()).toEqual({ rule: 'decision.not-a-decision', reason: 'This ticket is not a Decision, so it has no outcome to choose.' });
    const same = await post('owner', one.d, { outcome: null, dryRun: true });
    expect(same.statusCode).toBe(422);
    expect(same.json()).toEqual({ rule: 'decision.same-outcome', reason: 'There is no decision to clear.' });
    expect(await ledger()).toBe(before);
  });
});

describe('29.277 the write: the outcome and the finishing transition as one batch, by the caller', () => {
  it('29.277 a stranger, a deleted or unknown ticket and no session answer the shared 404 or 401; a body with an unknown member is a 400; nothing is written', async () => {
    const stranger = await post('stranger', two.d, { outcome: 'Yes' });
    const unknown = await post('owner', newUlid(), { outcome: 'Yes' });
    expect(stranger.statusCode).toBe(404);
    expect(unknown.statusCode).toBe(404);
    expect(stranger.body).toBe(unknown.body);
    // a DRAFT Decision is the same 404 for its own author, dry run and write alike (`ticketIsLive` refuses every draft)
    const draftId = newUlid();
    await applyCommitted(db.pool, [makeCommitted({ workspaceId: read.world.workspaceId, actorId: read.world.owner, entity: { kind: 'ticket', id: draftId }, type: 'ticket.created', payload: { typeId: DECISION_TYPE_ID, projectId: read.world.projectId, parentId: null, title: 'A private choice', start: 'backlog', draft: true } })]);
    const before = await ledger(); // after the draft's own creation
    for (const dryRun of [true, false]) {
      const draft = await post('owner', draftId, { outcome: 'Yes', dryRun });
      expect(draft.statusCode, `dryRun ${dryRun}`).toBe(404);
      expect(draft.body, `dryRun ${dryRun}`).toBe(unknown.body);
    }
    const anonymous = await post(null, two.d, { outcome: 'Yes' });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.json()).toEqual(UNAUTHENTICATED_BODY);
    expect((await post('owner', two.d, { outcome: 'Yes', origin: 'mcp' })).statusCode).toBe(400);
    expect((await post('owner', two.d, {})).statusCode).toBe(400);
    expect(await ledger()).toBe(before);
  });

  it('29.277 deciding an unfinished Decision files ticket.decided and the finishing transition together, as the caller, from the web door; a revision on a finished one files the outcome alone; a stale from is 409 and writes nothing', async () => {
    const before = await ledger();
    const first = await post('owner', two.d, { outcome: 'Yes', from: null });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: null });
    const rows = (await db.pool.query<{ type: string; origin: string; actor_id: string; payload: Record<string, unknown> }>(
      'SELECT type, origin, actor_id, payload FROM events WHERE workspace_id = $1 AND entity_id = $2 ORDER BY seq DESC LIMIT 2', [read.world.workspaceId, two.d])).rows.reverse();
    expect(rows.map((r) => r.type)).toEqual(['ticket.decided', 'ticket.transitioned']);
    expect(rows.map((r) => [r.origin, r.actor_id])).toEqual([['web', read.world.owner], ['web', read.world.owner]]);
    expect(rows[0]!.payload).toEqual({ outcome: 'Yes', from: null });
    expect(rows[1]!.payload).toMatchObject({ to: 'done' });
    expect(await ledger()).toBe(before + 2);
    const state = (await db.pool.query<{ state_category: string }>('SELECT state_category FROM proj_tickets WHERE ticket_id = $1', [two.d])).rows[0]!;
    expect(state.state_category).toBe('terminal');

    // a revision of a finished Decision is the outcome alone; it comes through the owner's MCP token, so its origin is `mcp` (the first call's `web` is the control)
    const revised = await read.app.inject({ method: 'POST', url: url(two.d), headers: { authorization: `Bearer ${ownerMcp}` }, payload: { outcome: 'No', from: 'Yes' } });
    expect(revised.json()).toEqual({ filed: ['ticket.decided'], pass: 1, revised: { from: 'Yes', to: 'No' } });
    const viaMcp = (await db.pool.query<{ type: string; origin: string; actor_id: string }>(
      'SELECT type, origin, actor_id FROM events WHERE workspace_id = $1 AND entity_id = $2 ORDER BY seq DESC LIMIT 1', [read.world.workspaceId, two.d])).rows[0]!;
    expect(viaMcp).toEqual({ type: 'ticket.decided', origin: 'mcp', actor_id: read.world.owner });
    // control: the same `from` again is stale
    const afterRevision = await ledger();
    const stale = await post('owner', two.d, { outcome: 'Yes', from: 'Yes' });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().rule).toBe('decision.stale-from');
    expect(await ledger()).toBe(afterRevision);
  });

  it('29.277 record only: finishStateId null files ticket.decided alone, the Decision keeps its state and nothing settles; its dry run moves nothing; a close list with it is refused; control: omitted finishes as before', async () => {
    const before = await ledger();
    expect((await post('owner', five.d, { outcome: 'Yes', finishStateId: null, dryRun: true })).json()).toEqual({ plan: { moves: [], hiddenMoves: false, started: [], blocked: null } });
    const withClose = await post('owner', five.d, { outcome: 'Yes', finishStateId: null, closeStarted: [five.q] });
    expect(withClose.statusCode).toBe(422);
    expect(withClose.json().rule).toBe('decision.bad-close-started');
    expect(await ledger()).toBe(before);
    const recorded = await post('owner', five.d, { outcome: 'Yes', finishStateId: null });
    expect(recorded.statusCode).toBe(200);
    expect(recorded.json()).toEqual({ filed: ['ticket.decided'], pass: 1, revised: null });
    expect(await ledger()).toBe(before + 1); // no finishing transition from the route (the caller's ledger; the settler's own filings are read below)
    const state = (await db.pool.query<{ state_category: string; state_id: string }>('SELECT state_category, state_id FROM proj_tickets WHERE ticket_id = $1', [five.d])).rows[0]!;
    expect(state).toEqual({ state_category: 'open', state_id: 'todo' }); // it keeps the state it had, not merely "not terminal"
    // the route filed nothing on the branches
    const moved = (await db.pool.query<{ n: number }>("SELECT count(*)::int AS n FROM events WHERE entity_id = ANY($1) AND type IN ('ticket.transitioned', 'ticket.closed')", [[five.p, five.q]])).rows[0]!.n;
    expect(moved).toBe(0);
    // control: the same Decision, finishStateId omitted, now finishes to its first terminal state (a revision of an unfinished one)
    const finished = await post('owner', five.d, { outcome: 'No', from: 'Yes' });
    expect(finished.json()).toEqual({ filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: { from: 'Yes', to: 'No' } });
    // no flow-actor event follows the record-only decide (planner ruling 2026-10-04: T11-Q3). The settler is wired and runs one chain per
    // Decision, so once the finish's cascade has closed P5 (Yes, the branch left) the record-only run before it has finished too. Had that
    // run settled the open Decision on Yes, it would have closed Q5 as Not taken. The P5 wait is also the proof the settler is wired at all.
    await vi.waitFor(async () => expect(await flowEventsOn(five.p)).toBeGreaterThan(0), { timeout: 10_000 });
    expect(await flowEventsOn(five.q)).toBe(0);
  });

  it('29.277 a named finishStateId finishes there when it is a terminal state reachable from the current one; anything else is 422 decision.bad-finish-state in the dry run and the write, and nothing is written', async () => {
    const before = await ledger();
    for (const finishStateId of ['todo', 'no-such-state']) {
      const dry = await post('owner', six.d, { outcome: 'Yes', finishStateId, dryRun: true });
      expect(dry.statusCode, finishStateId).toBe(422);
      expect(dry.json().rule).toBe('decision.bad-finish-state');
      const write = await post('owner', six.d, { outcome: 'Yes', finishStateId });
      expect(write.statusCode, finishStateId).toBe(422);
      expect(write.json().rule).toBe('decision.bad-finish-state');
    }
    expect(await ledger()).toBe(before);
    // `dropped` is the SECOND terminal state of `wf-decide`: finishing to the first-declared one (`done`) would not satisfy this
    const named = await post('owner', six.d, { outcome: 'Yes', finishStateId: 'dropped' });
    expect(named.json()).toMatchObject({ filed: ['ticket.decided', 'ticket.transitioned'] });
    const rows = (await db.pool.query<{ payload: Record<string, unknown> }>("SELECT payload FROM events WHERE entity_id = $1 AND type = 'ticket.transitioned' ORDER BY seq DESC LIMIT 1", [six.d])).rows;
    expect(rows[0]!.payload).toMatchObject({ to: 'dropped' });
    // D-W3-53: on an ALREADY-finished Decision `finishStateId` is ignored, even one that would be refused on an unfinished one; the revision files the outcome alone
    const ignored = await post('owner', six.d, { outcome: 'No', from: 'Yes', finishStateId: 'todo' });
    expect(ignored.statusCode).toBe(200);
    expect(ignored.json()).toEqual({ filed: ['ticket.decided'], pass: 1, revised: { from: 'Yes', to: 'No' } });
  });
});

describe('29.278 the gates: a blocked or ill-formed choice writes nothing', () => {
  it('29.278 a started ticket on the branch not taken is named for a choice and is moved only when the person chose to close it; closeStarted may name only tickets of this Decision\'s flow (anything else is 422 decision.bad-close-started and nothing is written)', async () => {
    const before = await ledger();
    const dry = (await post('owner', three.d, { outcome: 'Yes', dryRun: true })).json().plan;
    expect(dry.started).toEqual([three.q]);
    expect(dry.moves).toEqual([]); // not chosen: it keeps going (P3 is on the chosen branch, so nothing else moves either)
    const chosen = (await post('owner', three.d, { outcome: 'Yes', closeStarted: [three.q], dryRun: true })).json().plan;
    expect(chosen.moves).toEqual([{ ticketId: three.q, kind: 'not-taken' }]);
    expect(chosen.started).toEqual([]); // once chosen it is a move, no longer a question
    const refused = await post('owner', three.d, { outcome: 'Yes', closeStarted: [outside] });
    expect(refused.statusCode).toBe(422);
    expect(refused.json().rule).toBe('decision.bad-close-started');
    expect(await ledger()).toBe(before);
    expect(await decidedCount(three.d)).toBe(0);
    // control: the same call naming the flow's own started ticket is filed
    const filed = await post('owner', three.d, { outcome: 'Yes', closeStarted: [three.q] });
    expect(filed.statusCode).toBe(200);
    expect(filed.json()).toMatchObject({ filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: null });
  });

  it('29.278 a choice that would close a branch whose epic has a started child is blocked, in a dry run and in the write; blocked writes nothing', async () => {
    const before = await ledger();
    const dry = (await post('owner', four.d, { outcome: 'Yes', dryRun: true })).json().plan;
    expect(dry.blocked).not.toBeNull();
    expect(dry.blocked.ticketId).toBe(four.epic);
    expect(dry.blocked.reason).toBe('child-open'); // the planner's code (Part 2 `SettleBlockReason`), not the sentence
    const blocked = await post('owner', four.d, { outcome: 'Yes' });
    expect(blocked.statusCode).toBe(422);
    expect(blocked.json().rule).toBe('decision.cascade-blocked');
    expect(dry.blocked.sentence).toBe(blocked.json().reason); // D-W3-55: the preview says what the refusal will say
    expect(await ledger()).toBe(before);
    expect(await decidedCount(four.d)).toBe(0);
    // control: the other branch has nothing started under it and is not blocked
    expect((await post('owner', four.d, { outcome: 'No', dryRun: true })).json().plan.blocked).toBeNull();
  });
});
