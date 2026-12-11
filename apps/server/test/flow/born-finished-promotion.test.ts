import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newUlid, SYSTEM_ACTOR_FLOW } from '@gisik-nokma/domain';
import { createFlowPromoter, triggeredByOf } from '../../src/flow/promote.js';
import { runFlowSweep } from '../../src/flow/sweep.js';
import { resetEntitySeqs } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { addTicket, ASSIGNEE, lead, ledger, PERSON, PROJECT, realIngest, seedFlowWorld, stateOf, step, TASK } from './flow-world.js';

/**
 * Born finished (owner ruling 2026-12-11) and the flow (WTG P2 T13/T14): a ticket created in a finished state is a
 * finished SOURCE exactly as one finished by a transition is (an edge is satisfied by the source's CATEGORY), so its
 * `leads_to` targets promote, through the listener and through the sweep. The person behind the promotion is its creator.
 */
let db: TestDatabase;
beforeEach(async () => {
  resetEntitySeqs();
  db = await createTestDatabase();
  await seedFlowWorld(db.pool);
});
afterEach(async () => {
  await db.drop();
});

const promoter = () => createFlowPromoter({ pool: db.pool, ingest: realIngest(db.pool), log: () => undefined });
/** A task created directly in `stateId` (no walk through the workflow), by `actorId`. */
async function bornIn(stateId: string, actorId = PERSON): Promise<string> {
  const id = newUlid();
  await step(db.pool, id, 'ticket.created', { typeId: TASK, projectId: PROJECT, parentId: null, title: `B ${id.slice(-4)}`, start: 'focus', stateId }, actorId);
  return id;
}

describe('29.475 a born-finished source promotes its target', () => {
  it('29.475 the link filed after the birth promotes the Backlog target, cause naming the source and its CREATOR; control: a source born in Doing does not', async () => {
    const source = await bornIn('done', ASSIGNEE);
    const target = await addTicket(db.pool);
    const link = await lead(db.pool, source, target);
    await promoter().onCommitted(link);
    expect(await stateOf(db.pool, target)).toBe('todo');
    expect((await ledger(db.pool, target, 'ticket.transitioned')).map((r) => ({ actor: r.actor_id, payload: r.payload }))).toEqual([
      { actor: SYSTEM_ACTOR_FLOW, payload: { to: 'todo', cause: { kind: 'led-to', sourceTicketId: source, triggeredBy: ASSIGNEE } } },
    ]);
    const open = await bornIn('doing');
    const target2 = await addTicket(db.pool);
    await promoter().onCommitted(await lead(db.pool, open, target2));
    expect(await stateOf(db.pool, target2)).toBe('backlog');
  });

  it('29.475 triggeredBy: a born-finished source names its creator; control: a Backlog ticket never moved still names the flow', async () => {
    expect(await triggeredByOf(db.pool, await bornIn('done', ASSIGNEE))).toBe(ASSIGNEE);
    expect(await triggeredByOf(db.pool, await addTicket(db.pool))).toBe(SYSTEM_ACTOR_FLOW);
  });

  it('29.475 the sweep repairs a lost promotion from a born-finished source; control: an open source leaves the target', async () => {
    const source = await bornIn('done');
    const target = await addTicket(db.pool);
    await lead(db.pool, source, target); // committed with no listener: the loss the sweep exists for
    const open = await bornIn('doing');
    const kept = await addTicket(db.pool);
    await lead(db.pool, open, kept);
    const report = await runFlowSweep({ pool: db.pool, ingest: realIngest(db.pool), log: () => undefined });
    expect(report.promoted).toBe(1);
    expect(await stateOf(db.pool, target)).toBe('todo');
    expect(await stateOf(db.pool, kept)).toBe('backlog');
  });

  it('29.475 wait-for-all: a born-finished source and a transition-finished one together satisfy the target; one born in Doing does not', async () => {
    const target = await addTicket(db.pool);
    await step(db.pool, target, 'ticket.field_set', { fieldId: 'waitForAll', value: true });
    const born = await bornIn('done');
    const moved = await addTicket(db.pool, { start: 'focus', moves: ['doing', 'done'] });
    await lead(db.pool, born, target);
    const last = await lead(db.pool, moved, target);
    await promoter().onCommitted(last);
    expect(await stateOf(db.pool, target)).toBe('todo');

    const target2 = await addTicket(db.pool);
    await step(db.pool, target2, 'ticket.field_set', { fieldId: 'waitForAll', value: true });
    const born2 = await bornIn('done');
    const live = await bornIn('doing');
    await lead(db.pool, born2, target2);
    await promoter().onCommitted(await lead(db.pool, live, target2));
    expect(await stateOf(db.pool, target2)).toBe('backlog');
  });
});
