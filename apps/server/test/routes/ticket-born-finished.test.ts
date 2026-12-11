import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DECISION_TYPE_ID, newUlid } from '@gisik-nokma/domain';
import { applyCommitted, makeCommitted } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { buildReadTestApp, type ReadRole, type ReadWorld } from '../helpers/read-app.js';
import { SCENARIO_NOW } from '../helpers/read-scenario.js';

/**
 * Born finished (owner ruling 2026-12-11), over the real door `POST /v1/events`: a ticket may be CREATED in a terminal state.
 * The one rule: it is exactly the ticket a creation in the initial state plus an immediate finish would leave, minus the
 * intermediate history. Every leg carries its control in the same `it`.
 */
let db: TestDatabase;
let read: ReadWorld;
beforeAll(async () => {
  db = await createTestDatabase();
  read = await buildReadTestApp(db);
  // A Decision type on the scenario's workflow (rank 3, like Task): the read world defines only epic and task.
  await applyCommitted(db.pool, [makeCommitted({
    workspaceId: read.world.workspaceId, actorId: read.userIds.owner, entity: { kind: 'ticket-type', id: DECISION_TYPE_ID }, type: 'ticket-type.defined',
    payload: { id: DECISION_TYPE_ID, name: 'Decision', icon: 'diamond', rank: 3, workflowId: read.world.workflowId, fields: [] },
  })]);
}, 120_000);
afterAll(async () => {
  await read.app.close();
  await db.drop();
});

const WS = (): string => read.world.workspaceId;
const PROJECT = (): string => read.world.projectId;

async function send(role: ReadRole, type: string, id: string, payload: unknown): Promise<Record<string, unknown>> {
  const res = await read.app.inject({
    method: 'POST', url: '/v1/events', headers: read.authOf(role),
    payload: { events: [{ id: newUlid(), workspaceId: WS(), entity: { kind: 'ticket', id }, type, version: 1, payload, actorId: read.userIds[role], origin: 'web', clientTime: SCENARIO_NOW.toISOString() }] },
  });
  expect(res.statusCode, res.body).toBe(200);
  return (res.json() as { results: Array<Record<string, unknown>> }).results[0] ?? {};
}
const create = (id: string, extra: Record<string, unknown> = {}, typeId = 'task', role: ReadRole = 'member') =>
  send(role, 'ticket.created', id, { typeId, projectId: PROJECT(), parentId: null, title: `Born ${id.slice(-4)}`, start: 'focus', ...extra });

type Row = {
  state_id: string; state_category: string; closed_at: Date | null; closed_by: string | null; reopened_at: Date | null;
  started_at: Date | null; ended_at: Date | null; periods: unknown; transitions: unknown; created_by: string | null;
};
async function rowOf(id: string): Promise<Row> {
  const { rows } = await db.pool.query<Row>(
    'SELECT state_id, state_category, closed_at, closed_by, reopened_at, started_at, ended_at, periods, transitions, created_by FROM proj_tickets WHERE ticket_id = $1', [id]);
  return rows[0]!;
}
const ledgerTypes = async (id: string): Promise<string[]> =>
  (await db.pool.query<{ type: string }>("SELECT type FROM events WHERE entity_kind = 'ticket' AND entity_id = $1 ORDER BY seq", [id])).rows.map((r) => r.type);

describe('29.470 born finished is exactly a created-then-finished ticket, minus the history', () => {
  it('29.470 the row is terminal, not closed, never started; the ledger holds the one creation; control: the finished twin differs only in the period and the move', async () => {
    const born = newUlid();
    expect(await create(born, { stateId: 'done' })).toMatchObject({ status: 'committed' });
    const twin = newUlid();
    expect(await create(twin)).toMatchObject({ status: 'committed' });
    expect(await send('member', 'ticket.transitioned', twin, { to: 'done' })).toMatchObject({ status: 'committed' });

    const a = await rowOf(born);
    const b = await rowOf(twin);
    expect(a).toMatchObject({ state_id: 'done', state_category: 'terminal', closed_at: null, closed_by: null, reopened_at: null, created_by: read.userIds.member });
    // no work period: `actual` is null (WTG P2 T9)
    expect(a.started_at).toBeNull();
    expect(a.ended_at).toBeNull();
    expect(a.periods).toEqual([]);
    expect(a.transitions).toEqual([]);
    expect(await ledgerTypes(born)).toEqual(['ticket.created']);
    // the control: the same finish by a TRANSITION is terminal and not closed too, and records the move and a zero-length period
    expect(b).toMatchObject({ state_id: 'done', state_category: 'terminal', closed_at: null, reopened_at: null });
    expect((b.periods as unknown[]).length).toBe(1);
    expect((b.transitions as unknown[]).length).toBe(1);
  });

  it('29.470 it reopens like any finished ticket: a move out is accepted and opens a period', async () => {
    const born = newUlid();
    await create(born, { stateId: 'done' });
    expect(await send('member', 'ticket.transitioned', born, { to: 'doing' })).toMatchObject({ status: 'committed' });
    const row = await rowOf(born);
    expect(row).toMatchObject({ state_id: 'doing', state_category: 'active' });
    expect(row.started_at).not.toBeNull();
    expect(row.ended_at).toBeNull();
  });

  it('29.470 it can then be closed like any finished ticket (the close is a later act); control: a ticket that is not finished cannot', async () => {
    const born = newUlid();
    await create(born, { stateId: 'done' });
    expect(await send('member', 'ticket.closed', born, {})).toMatchObject({ status: 'committed' });
    expect((await rowOf(born)).closed_at).not.toBeNull();
    const open = newUlid();
    await create(open, { stateId: 'doing' });
    expect(await send('member', 'ticket.closed', open, {})).toMatchObject({ status: 'refused', rule: 'close-requires-terminal' });
  });
});

describe('29.471 a Decision cannot be born finished', () => {
  it('29.471 refused with its own rule and sentence, nothing written; control: the same Decision born in Doing is created', async () => {
    const id = newUlid();
    expect(await create(id, { stateId: 'done' }, DECISION_TYPE_ID)).toMatchObject({
      status: 'refused', rule: 'decision.not-born-finished',
      reason: 'A decision is finished by deciding, so it cannot be created finished. Create it in an open state, then choose its outcome.',
    });
    expect(await ledgerTypes(id)).toEqual([]);
    expect(await create(newUlid(), { stateId: 'doing' }, DECISION_TYPE_ID)).toMatchObject({ status: 'committed' });
  });
});

describe('29.472 a finished child under a finished parent; the rollup counts it', () => {
  it('29.472 accepted; control: a live child under the same parent is still refused toward the reopen; the parent rollup counts the finished child', async () => {
    const parent = newUlid();
    expect(await create(parent, { stateId: 'done' }, 'epic')).toMatchObject({ status: 'committed' });
    const child = newUlid();
    expect(await create(child, { stateId: 'done', parentId: parent })).toMatchObject({ status: 'committed' });
    expect(await create(newUlid(), { stateId: 'doing', parentId: parent })).toMatchObject({ status: 'refused', rule: 'hierarchy.parent-terminal' });
    const { rows } = await db.pool.query('SELECT total_children, open_children, active_children, terminal_children FROM proj_rollups WHERE parent_ticket_id = $1', [parent]);
    expect(rows).toEqual([{ total_children: 1, open_children: 0, active_children: 0, terminal_children: 1 }]);
  });
});

describe('29.473 a draft cannot be born finished (drafts D5: a draft is born in the Backlog)', () => {
  it('29.473 refused at the door with the draft sentence, nothing written; control: the same draft without a stateId is created', async () => {
    const id = newUlid();
    const res = await create(id, { stateId: 'done', draft: true });
    expect(res).toMatchObject({ status: 'invalid' });
    expect(JSON.stringify(res)).toContain('a draft is born in the backlog');
    expect(await ledgerTypes(id)).toEqual([]);
    expect(await create(newUlid(), { start: 'backlog', draft: true })).toMatchObject({ status: 'committed' });
  });
});

describe('29.474 a born-finished ticket is never overdue, stale or an attention item', () => {
  it('29.474 absent from the attention strip with a past due date; control: the same ticket born in Doing is there', async () => {
    const dueDate = { date: '2026-01-05' };
    const assigneeId = read.userIds.member;
    const born = newUlid();
    const live = newUlid();
    await create(born, { stateId: 'done', dueDate, assigneeId });
    await create(live, { stateId: 'doing', dueDate, assigneeId });
    const res = await read.app.inject({ method: 'GET', url: `/v1/workspaces/${WS()}/attention`, headers: read.authOf('member') });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain(live);
    expect(res.body).not.toContain(born);
  });
});

describe('13.2410 the board card of a born-finished ticket names its creation, over the real door', () => {
  it('13.2410 the real create then the real board read: born finished and born in the initial state read via created; control: the same ticket after a real transition reads via moved', async () => {
    const [done, initial, moved] = [newUlid(), newUlid(), newUlid()];
    await create(done, { stateId: 'done' });
    await create(initial);
    await create(moved);
    expect(await send('member', 'ticket.transitioned', moved, { to: 'doing' })).toMatchObject({ status: 'committed' });
    const res = await read.app.inject({ method: 'GET', url: `/v1/projects/${PROJECT()}/board`, headers: read.authOf('member') });
    expect(res.statusCode, res.body).toBe(200);
    const cards = (res.json() as { columns: Array<{ cards: Array<{ ticketId: string; stateProvenance: { via?: string } }> }> }).columns.flatMap((c) => c.cards);
    const via = (id: string) => cards.find((c) => c.ticketId === id)?.stateProvenance.via;
    expect(via(done)).toBe('created');
    expect(via(initial)).toBe('created');
    expect(via(moved)).toBe('moved');
  });
});
