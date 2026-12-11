// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DECISION_TYPE_ID, newUlid, SYSTEM_ACTOR_FLOW, type LedgerEvent } from '@gisik-nokma/domain';
import { applyCommitted, makeCommitted } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { buildReadTestApp, type ReadWorld } from '../helpers/read-app.js';

let db: TestDatabase;
let read: ReadWorld;

// The default "Simple kanban" shape: To do > Doing > Done, no To do > Done edge, a second finished state reachable from To do.
const kanban = { todo: newUlid(), doing: newUlid(), plain: newUlid() };
const nodes = { p: newUlid(), q: newUlid(), p2: newUlid(), q2: newUlid(), p3: newUlid(), q3: newUlid() };

const url = (ticketId: string) => `/v1/workspaces/${read.world.workspaceId}/tickets/${ticketId}/decide`;
const post = (ticketId: string, payload: unknown) => read.app.inject({ method: 'POST', url: url(ticketId), headers: read.authOf('owner'), payload: payload as never });
const ledger = async (): Promise<number> =>
  (await db.pool.query<{ n: number }>('SELECT count(*)::int AS n FROM events WHERE workspace_id = $1 AND actor_id <> $2', [read.world.workspaceId, SYSTEM_ACTOR_FLOW])).rows[0]!.n;

beforeAll(async () => {
  db = await createTestDatabase();
  read = await buildReadTestApp(db, { settler: true });
  const ws = { workspaceId: read.world.workspaceId, actorId: read.world.owner };
  const create = (ticket: string, title: string, typeId = 'task'): LedgerEvent =>
    makeCommitted({ ...ws, entity: { kind: 'ticket', id: ticket }, type: 'ticket.created', payload: { typeId, projectId: read.world.projectId, parentId: null, title } });
  const link = (from: string, to: string, label: string): LedgerEvent =>
    makeCommitted({ ...ws, entity: { kind: 'ticket', id: from }, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: to, label } });
  await applyCommitted(db.pool, [
    makeCommitted({
      ...ws,
      entity: { kind: 'workflow', id: 'wf-kanban' },
      type: 'workflow.defined',
      payload: {
        id: 'wf-kanban',
        version: 1,
        name: 'Simple kanban',
        initialStateId: 'todo',
        states: [
          { id: 'todo', name: 'To do', category: 'open' },
          { id: 'doing', name: 'Doing', category: 'active' },
          { id: 'done', name: 'Done', category: 'terminal' },
          { id: 'dropped', name: 'Dropped', category: 'terminal' },
        ],
        transitions: [
          { from: '*', to: 'todo', rules: [] },
          { from: 'todo', to: 'doing', rules: [] },
          { from: 'doing', to: 'done', rules: [] },
          { from: 'todo', to: 'dropped', rules: [] },
        ],
      },
    }),
    makeCommitted({ ...ws, entity: { kind: 'ticket-type', id: DECISION_TYPE_ID }, type: 'ticket-type.defined', payload: { id: DECISION_TYPE_ID, name: 'Decision', icon: 'help', rank: 3, workflowId: 'wf-kanban', fields: [] } }),
    create(kanban.todo, 'Decide in To do', DECISION_TYPE_ID), create(nodes.p, 'Yes branch'), create(nodes.q, 'No branch'), link(kanban.todo, nodes.p, 'Yes'), link(kanban.todo, nodes.q, 'No'),
    create(kanban.doing, 'Decide in Doing', DECISION_TYPE_ID), create(nodes.p2, 'Yes branch 2'), create(nodes.q2, 'No branch 2'), link(kanban.doing, nodes.p2, 'Yes'), link(kanban.doing, nodes.q2, 'No'),
    makeCommitted({ ...ws, entity: { kind: 'ticket', id: kanban.doing }, type: 'ticket.transitioned', payload: { to: 'doing' } }),
    create(kanban.plain, 'Decide, record only', DECISION_TYPE_ID), create(nodes.p3, 'Yes branch 3'), create(nodes.q3, 'No branch 3'), link(kanban.plain, nodes.p3, 'Yes'), link(kanban.plain, nodes.q3, 'No'),
  ]);
}, 60_000);
afterAll(async () => {
  await read.app.close();
  await db.drop();
});

describe('29.277 a Decision whose workflow cannot finish it from where it is', () => {
  it('29.277 the dry run names the finished states it CAN reach instead of a dead end at the write; the write with the default is refused and writes nothing; control: a Decision in Doing asks nothing', async () => {
    const before = await ledger();
    const dry = await post(kanban.todo, { outcome: 'Yes', dryRun: true });
    expect(dry.statusCode).toBe(200);
    expect(dry.json().plan.finish).toEqual({ options: [{ id: 'dropped', name: 'Dropped' }] });
    const blind = await post(kanban.todo, { outcome: 'Yes' });
    expect(blind.statusCode).toBe(422);
    expect(await ledger()).toBe(before);
    // control: Doing reaches Done, so the default works and no question rides along
    const doing = await post(kanban.doing, { outcome: 'Yes', dryRun: true });
    expect(doing.json().plan).not.toHaveProperty('finish');
    // control: a clear is never asked a finishing question, nor is a record-only choice
    expect((await post(kanban.todo, { outcome: 'Yes', finishStateId: null, dryRun: true })).json().plan).not.toHaveProperty('finish');
    expect(await ledger()).toBe(before);
  });

  it('29.277 the option the dry run named finishes there; recording only files the outcome alone and keeps the state', async () => {
    const named = await post(kanban.todo, { outcome: 'Yes', finishStateId: 'dropped' });
    expect(named.statusCode).toBe(200);
    expect(named.json().filed).toEqual(['ticket.decided', 'ticket.transitioned']);
    const only = await post(kanban.plain, { outcome: 'No', finishStateId: null });
    expect(only.statusCode).toBe(200);
    expect(only.json().filed).toEqual(['ticket.decided']);
  });
});
