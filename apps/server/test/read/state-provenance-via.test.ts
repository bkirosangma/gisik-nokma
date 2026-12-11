import { afterAll, beforeAll, expect, it } from 'vitest';
import { newUlid } from '@gisik-nokma/domain';
import { stateProvenanceFor } from '../../src/read/state-provenance.js';
import { readLatestSnapshot } from '../../src/ledger/snapshot-store.js';
import { buildLedgerDeps } from '../../src/sync/ledger-deps.js';
import { foldTicketHead, runSnapshotPass } from '../../src/sync/snapshot-writer.js';
import { applyCommitted, makeCommitted } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';

/**
 * Born-finished card line (task born-finished-card-line, 13.2410): the claim that produced a ticket's CURRENT state names
 * the EVENT that made it. `via: 'created'` for a creation (initial state or born finished) and a publish, `'moved'` for a
 * transition, so the board card can say "Created in Done by …" and not "Moved to Done by …" for a ticket nobody moved.
 */

let db: TestDatabase;
const WS = newUlid();
const PRJ = newUlid();
const WF = newUlid();
const TYPE_ID = 'via-task';

beforeAll(async () => {
  db = await createTestDatabase();
  await applyCommitted(db.pool, [
    makeCommitted({
      workspaceId: WS,
      actorId: newUlid(),
      entity: { kind: 'workflow', id: WF },
      type: 'workflow.defined',
      payload: {
        id: WF,
        version: 1,
        name: 'Via flow',
        initialStateId: 'todo',
        states: [
          { id: 'todo', name: 'To do', category: 'open' },
          { id: 'doing', name: 'Doing', category: 'active' },
          { id: 'done', name: 'Done', category: 'terminal' },
        ],
        transitions: [
          { from: '*', to: 'todo', rules: [] },
          { from: '*', to: 'doing', rules: [] },
          { from: '*', to: 'done', rules: [] },
        ],
      },
    }),
    makeCommitted({
      workspaceId: WS,
      actorId: newUlid(),
      entity: { kind: 'ticket-type', id: TYPE_ID },
      type: 'ticket-type.defined',
      payload: { id: TYPE_ID, name: 'Via task', icon: 'check', rank: 3, workflowId: WF, fields: [] },
    }),
  ]);
}, 60_000);

afterAll(async () => {
  await db.drop();
});

const T0 = '2026-08-02T09:00:00.000Z';
const T1 = '2026-08-10T09:00:00.000Z';
const at = (t: string) => ({ clientTime: t, serverTime: t });

it('13.2410 the state claim names its event: created (initial state), created (born finished) and published read via created; a transition reads via moved', async () => {
  const [initial, bornDone, moved, drafted, author] = [newUlid(), newUlid(), newUlid(), newUlid(), newUlid()];
  const create = (id: string, extra: Record<string, unknown>) =>
    makeCommitted({ workspaceId: WS, actorId: author, entity: { kind: 'ticket', id }, type: 'ticket.created',
      payload: { typeId: TYPE_ID, projectId: PRJ, parentId: null, title: id, ...extra }, ...at(T0) });
  await applyCommitted(db.pool, [
    create(initial, {}),
    create(bornDone, { stateId: 'done' }),
    create(moved, {}),
    create(drafted, { start: 'backlog', draft: true }),
    makeCommitted({ workspaceId: WS, actorId: author, entity: { kind: 'ticket', id: moved }, type: 'ticket.transitioned',
      payload: { to: 'done' }, ...at(T1) }),
    makeCommitted({ workspaceId: WS, actorId: author, entity: { kind: 'ticket', id: drafted }, type: 'ticket.published',
      payload: { projectId: PRJ }, ...at(T1) }),
  ]);
  const provenance = await stateProvenanceFor(db.pool, [initial, bornDone, moved, drafted]);
  expect(provenance.get(initial)?.via).toBe('created');
  expect(provenance.get(bornDone)?.via).toBe('created');
  // CONTROL: the same ticket shape, but moved — if every claim read 'created' the three above would pass vacuously.
  expect(provenance.get(moved)?.via).toBe('moved');
  expect(provenance.get(drafted)?.via).toBe('created');

  // The snapshot block (bootstrap → replica) carries it the same way.
  const client = await db.pool.connect();
  try {
    const deps = await buildLedgerDeps(client, WS);
    expect((await foldTicketHead(client, bornDone, deps))?.provenance?.state.via).toBe('created');
    expect((await foldTicketHead(client, moved, deps))?.provenance?.state.via).toBe('moved');
    // And the STORED block the bootstrap serves as-is (`sync-routes.ts` hands `snapshot.provenance` through unfiltered).
    await runSnapshotPass(db.pool, { minEvents: 0 });
    expect((await readLatestSnapshot(client, 'ticket', bornDone))?.provenance?.state.via).toBe('created');
    expect((await readLatestSnapshot(client, 'ticket', moved))?.provenance?.state.via).toBe('moved');
  } finally {
    client.release();
  }
});
