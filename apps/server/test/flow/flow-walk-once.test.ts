import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { membershipId, newUlid, type LedgerEvent } from '@gisik-nokma/domain';
import type { Queryable } from '../../src/db/queryable.js';
import { readFlowView } from '../../src/flow/flow-view.js';
import { FLOW_MAX_RINGS, walkFlow, type FlowWalk } from '../../src/flow/read-flow.js';
import { resolveEffectiveRole } from '../../src/permissions/effective-role.js';
import { applyCommitted, makeCommitted } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { insertUser, seedDraft, seedWorkspace, type TWorkspace } from '../timeline/helpers/world.js';
import { ringWalkFlow } from './ring-walk-oracle.js';

/**
 * 29.292's walk, once. `walkFlow` resolves the viewer's visibility once (two statements for the whole walk) instead of one statement per
 * ring. Three things pin that, none of them load-dependent:
 *
 * - the STATEMENT COUNT of `readFlowView` for a member, pinned exactly (CONTROL: the owner's, which is the same: the walk's
 *   statement count no longer depends on the viewer's role or on the flow's depth);
 * - EQUIVALENCE: for a 300-ticket flow a member sees only part of (holes, an assignee arm, a deleted ticket, the member's own
 *   draft, a cap, a 31st ring), `walkFlow` and `test/flow/ring-walk-oracle.ts` (the OLD ring-by-ring code, copied from the base sha)
 *   answer byte for byte, for every kind of viewer;
 * - the privacy legs of `read-flow.test.ts` / `flow-view.test.ts` (the withheld cause, the withheld outcome, hidden Decisions,
 *   Not-taken, drafts) stay as they were: this file adds to them and changes none.
 */
let db: TestDatabase;
let ama: string;
let bo: string;
let dee: string;
let gus: string;
let w: TWorkspace;
let big: { root: string; ids: string[]; hole: string; deleted: string; draft: string };
let deepRoot = '';
let exactRoot = '';
let longRoot = '';
let cliqueRoot = '';
const workspaceId = (): string => w.workspaceId;

beforeAll(async () => {
  db = await createTestDatabase();
  [ama, bo, dee, gus] = [newUlid(), newUlid(), newUlid(), newUlid()] as [string, string, string, string];
  for (const [id, name] of [[ama, 'Ama'], [bo, 'Bo'], [dee, 'Dee'], [gus, 'Gus']] as const) await insertUser(db.pool, id, name);
  w = await seedWorkspace(db.pool, ama, [bo, dee]);
  await applyCommitted(db.pool, [
    makeCommitted({ workspaceId: w.workspaceId, actorId: ama, entity: { kind: 'membership', id: membershipId(w.workspaceId, gus) }, type: 'membership.granted', payload: { userId: gus, role: 'guest' } }),
  ]);
  const ev: LedgerEvent[] = [];
  const as = (id: string, type: string, payload: Record<string, unknown>) =>
    makeCommitted({ workspaceId: w.workspaceId, actorId: ama, entity: { kind: 'ticket', id }, type, payload });
  // The 300: a root and 13 chains of 23 (the perf world's shape). Chain 0 node 7, chain 3 node 12 and chain 6 node 5 are explicit
  // to ama alone (a HOLE for bo and dee: nothing behind it is reached); chain 1 node 5 is explicit to ama but ASSIGNED to bo (the
  // assignee arm admits it for bo only); chain 2 node 9 is deleted; chain 4 node 3 is explicit to ama and dee (bo's hole, dee's node).
  const root = newUlid();
  const ids = [root];
  ev.push(as(root, 'ticket.created', { typeId: 'task', projectId: w.p1, parentId: null, title: 'Root', estimate: 1 }));
  let hole = '';
  let deleted = '';
  for (let j = 0; j < 13; j += 1) {
    let prev = root;
    for (let i = 1; i <= 23; i += 1) {
      const id = newUlid();
      ids.push(id);
      ev.push(as(id, 'ticket.created', { typeId: i % 10 === 0 ? 'decision' : 'task', projectId: i % 2 === 0 ? w.p1 : w.p2, parentId: null, title: `N ${j}.${i}`, estimate: 1 }));
      ev.push(as(prev, 'ticket.link_added', { kind: 'leads_to', targetId: id, ...((i - 1) % 10 === 0 && i > 1 ? { label: 'Go' } : {}) }));
      if ((j === 0 && i === 7) || (j === 3 && i === 12) || (j === 6 && i === 5)) {
        ev.push(as(id, 'visibility.set', { ticketId: id, mode: 'explicit', userIds: [ama] }));
        if (j === 0) hole = id;
      }
      if (j === 1 && i === 5) {
        ev.push(as(id, 'visibility.set', { ticketId: id, mode: 'explicit', userIds: [ama] }), as(id, 'ticket.assigned', { assigneeId: bo }));
      }
      if (j === 4 && i === 3) ev.push(as(id, 'visibility.set', { ticketId: id, mode: 'explicit', userIds: [ama, dee] }));
      if (j === 2 && i === 9) {
        ev.push(as(id, 'ticket.deleted', {}));
        deleted = id;
      }
      prev = id;
    }
  }
  // A 36-ticket chain: ring 35 is past FLOW_MAX_RINGS (30), so the read is truncated at ring 30 (31 tickets).
  deepRoot = newUlid();
  ev.push(as(deepRoot, 'ticket.created', { typeId: 'task', projectId: w.p1, parentId: null, title: 'Deep 0', estimate: 1 }));
  let prev = deepRoot;
  for (let i = 1; i < 36; i += 1) {
    const id = newUlid();
    ev.push(as(id, 'ticket.created', { typeId: 'task', projectId: w.p1, parentId: null, title: `Deep ${i}`, estimate: 1 }), as(prev, 'ticket.link_added', { kind: 'leads_to', targetId: id }));
    prev = id;
  }
  // A 31-ticket chain: its last ticket is ring 30, the deepest ring a read serves, so it is NOT truncated (the control of the 36).
  exactRoot = newUlid();
  ev.push(as(exactRoot, 'ticket.created', { typeId: 'task', projectId: w.p1, parentId: null, title: 'Exact 0', estimate: 1 }));
  let before = exactRoot;
  for (let i = 1; i <= FLOW_MAX_RINGS; i += 1) {
    const id = newUlid();
    ev.push(as(id, 'ticket.created', { typeId: 'task', projectId: w.p1, parentId: null, title: `Exact ${i}`, estimate: 1 }), as(before, 'ticket.link_added', { kind: 'leads_to', targetId: id }));
    before = id;
  }
  // A 46-ticket chain, seeded at its FIRST ticket: 45 links, past the component read's bound (FLOW_MAX_RINGS + 1 = 31 links).
  longRoot = newUlid();
  ev.push(as(longRoot, 'ticket.created', { typeId: 'task', projectId: w.p1, parentId: null, title: 'Long 0', estimate: 1 }));
  let tail = longRoot;
  for (let i = 1; i <= 45; i += 1) {
    const id = newUlid();
    ev.push(as(id, 'ticket.created', { typeId: 'task', projectId: w.p1, parentId: null, title: `Long ${i}`, estimate: 1 }), as(tail, 'ticket.link_added', { kind: 'leads_to', targetId: id }));
    tail = id;
  }
  // A 30-ticket clique: every pair linked once (435 links). Its component read must stay at N * (depth + 1) rows.
  const clique = Array.from({ length: 30 }, () => newUlid());
  cliqueRoot = clique[0] as string;
  clique.forEach((id, i) => ev.push(as(id, 'ticket.created', { typeId: 'task', projectId: w.p1, parentId: null, title: `Clique ${i}`, estimate: 1 })));
  clique.forEach((from, i) => clique.slice(i + 1).forEach((to) => ev.push(as(from, 'ticket.link_added', { kind: 'leads_to', targetId: to }))));
  await applyCommitted(db.pool, ev);
  // bo's own DRAFT, linked INTO the flow from chain 5 node 4 (a leads_to the draft's author alone can walk to).
  const draft = await seedDraft(db.pool, { authorId: bo, workspaceId: w.workspaceId, projectId: w.p1, title: 'Bo draft' });
  await applyCommitted(db.pool, [makeCommitted({ workspaceId: w.workspaceId, actorId: bo, entity: { kind: 'ticket', id: draft }, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: ids[1 + 5 * 23 + 3] as string } })]);
  big = { root, ids, hole, deleted, draft };
}, 600_000);
afterAll(async () => {
  await db.drop();
});

/** The whole walk as text: the read, each node's folded state, its state name and the blocks, in the order the walk returned them. */
const wire = (walk: FlowWalk): string =>
  JSON.stringify({ read: walk.read, states: [...walk.states], stateNames: [...walk.stateNames], blocks: walk.blocks });

function counted(): { pool: Queryable; count: () => number } {
  let n = 0;
  const pool = new Proxy(db.pool, {
    get(target, prop, receiver) {
      if (prop !== 'query') return Reflect.get(target, prop, receiver) as unknown;
      return (...args: unknown[]) => {
        n += 1;
        return (target.query as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  }) as unknown as Queryable;
  return { pool, count: () => n };
}

/** Measured: `readFlowView` for a member of the 300-ticket flow (the old walk: 48 at 24 rings). The walk is two of them (the old walk alone was 25 at 24 rings). */
const STATEMENTS = 25;
const ARGS = (seedId: string, viewerId: string | null, cap?: number) => ({ workspaceId: workspaceId(), seedId, viewerId, ...(cap === undefined ? {} : { cap }) });

describe('29.292 the flow walk resolves the viewer once, not once per ring', () => {
  it('29.292 a member with a partial view of the 300-ticket flow reads byte-identically to the old ring-by-ring walk, for every kind of viewer', async () => {
    const viewers: Array<[string, string | null]> = [['owner', ama], ['member bo (assignee arm, own draft)', bo], ['member dee (explicit seat)', dee], ['guest', gus], ['the system', null]];
    for (const [label, viewerId] of viewers) {
      const next = await walkFlow(db.pool, ARGS(big.root, viewerId));
      const old = await ringWalkFlow(db.pool, ARGS(big.root, viewerId));
      expect(wire(next), label).toBe(wire(old));
    }
    // CONTROLS: the equivalence is not two empty answers, and the views really differ by viewer. The owner loses the deleted ticket
    // and the 14 behind it (chain 2 from node 9: 15 tickets); bo also loses what hangs behind four holes and gains his own draft;
    // dee sees the seat bo does not.
    const reached = async (v: string | null): Promise<number> => (await walkFlow(db.pool, ARGS(big.root, v))).read.reached;
    expect(await reached(ama)).toBe(300 - 15);
    expect(await reached(bo)).toBe(300 - 15 - 17 - 12 - 19 - 21 + 1);
    expect(await reached(dee)).toBe(300 - 15 - 17 - 12 - 19 - 19);
    expect(await reached(gus)).toBe(0);
    expect(await reached(null)).toBe(300 - 15); // the system reads what the owner reads
    const bobs = (await walkFlow(db.pool, ARGS(big.root, bo))).read.nodes.map((n) => n.id);
    expect(bobs).toContain(big.draft); // his own draft: the own-draft arm
    expect(bobs).not.toContain(big.hole);
    expect(bobs).not.toContain(big.deleted);
  }, 180_000);

  it('29.292 the cap, the 31st ring, a seed that is a hole and a seed in the wrong workspace read byte-identically too; control: the 31-ticket chain is whole, the 36-ticket one is cut', async () => {
    const cases: Array<[string, string, string | null, number | undefined]> = [
      ['cap 100, owner', big.root, ama, 100],
      ['cap 100, member', big.root, bo, 100],
      ['cap 1', big.root, bo, 1],
      ['36-ticket chain, owner', deepRoot, ama, undefined],
      ['36-ticket chain, member', deepRoot, bo, undefined],
      ['31-ticket chain, member', exactRoot, bo, undefined],
      ['the seed is a hole for bo', big.hole, bo, undefined],
      ['the seed is deleted', big.deleted, ama, undefined],
      ['the seed is unknown', newUlid(), ama, undefined],
    ];
    for (const [label, seedId, viewerId, cap] of cases) {
      expect(wire(await walkFlow(db.pool, ARGS(seedId, viewerId, cap))), label).toBe(wire(await ringWalkFlow(db.pool, ARGS(seedId, viewerId, cap))));
    }
    const cut = (await walkFlow(db.pool, ARGS(deepRoot, bo))).read;
    expect([cut.reached, cut.truncated]).toEqual([FLOW_MAX_RINGS + 1, true]);
    const whole = (await walkFlow(db.pool, ARGS(exactRoot, bo))).read;
    expect([whole.reached, whole.truncated]).toEqual([FLOW_MAX_RINGS + 1, false]);
    const capped = (await walkFlow(db.pool, ARGS(big.root, bo, 100))).read;
    expect([capped.truncated, capped.nodes.length]).toEqual([true, 100]);
  });

  it("29.292 readFlowView for a member serves the old walk's tickets, and its read count is the same for the owner, for a deep flow and for a wide one", async () => {
    const viewAs = async (viewerId: string, seedId: string): Promise<{ ids: string[]; statements: number }> => {
      const eff = await resolveEffectiveRole(db.pool, viewerId, workspaceId());
      const c = counted();
      const view = await readFlowView(c.pool, { workspaceId: workspaceId(), seedId, viewerId, eff });
      return { ids: view.nodes.map((n) => n.id), statements: c.count() };
    };
    const member = await viewAs(bo, big.root);
    const owner = await viewAs(ama, big.root);
    const oldIds = (await ringWalkFlow(db.pool, ARGS(big.root, bo))).read.nodes.map((n) => n.id);
    expect([...member.ids].sort()).toEqual([...oldIds].sort()); // the privacy contract: the member's view is the old view, ticket for ticket
    expect(member.ids.length).toBeGreaterThan(150);
    expect(member.ids.length).toBeLessThan(owner.ids.length);
    // The pin: exactly STATEMENTS, whatever the role, the width or the depth (the old walk issued one per ring, 48 for the
    // 24-ring flow of the perf world). CONTROL: the owner's count, and a 36-deep flow's count, are the same number.
    expect(member.statements).toBe(STATEMENTS);
    expect(owner.statements).toBe(member.statements);
    expect((await viewAs(bo, deepRoot)).statements).toBe(member.statements);
  });

  /** The rows the component CTE holds for a read of `seedId` as the owner, from EXPLAIN (ANALYZE) of the very statement `walkFlow` issues. */
  async function componentRows(seedId: string): Promise<number> {
    const seen: Array<{ text: string; values: unknown[] }> = [];
    const spy = new Proxy(db.pool, {
      get(target, prop, receiver) {
        if (prop !== 'query') return Reflect.get(target, prop, receiver) as unknown;
        return (text: string, values?: unknown[]) => {
          if (typeof text === 'string' && text.includes('WITH RECURSIVE comp')) seen.push({ text, values: values ?? [] });
          return (target.query as (t: string, v?: unknown[]) => Promise<unknown>)(text, values);
        };
      },
    }) as unknown as Queryable;
    await walkFlow(spy, ARGS(seedId, ama));
    expect(seen).toHaveLength(1);
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL statement_timeout = 15000'); // a component read with no depth bound loops: fail, do not hang
      const plan = await client.query<{ 'QUERY PLAN': string }>(`EXPLAIN (ANALYZE, TIMING OFF) ${seen[0]!.text}`, seen[0]!.values);
      const lines = plan.rows.map((r) => r['QUERY PLAN']);
      const at = lines.findIndex((l) => l.includes('CTE comp'));
      return Number(/Recursive Union.*actual rows=(\d+)/.exec(lines[at + 1] ?? '')?.[1]);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  }

  it('29.292 the link-only component read stops at link distance FLOW_MAX_RINGS + 1: a 46-ticket chain holds the rows within 31 links of its end, not 46 tickets deep; control: the read still serves 31 tickets truncated', async () => {
    const read = (await walkFlow(db.pool, ARGS(longRoot, ama))).read;
    expect([read.reached, read.truncated]).toEqual([FLOW_MAX_RINGS + 1, true]);
    // (id, depth) rows: the ticket k links out is reached at depth k, k + 2, ... up to FLOW_MAX_RINGS + 1.
    let expected = 0;
    for (let k = 0; k <= FLOW_MAX_RINGS + 1; k += 1) expected += Math.floor((FLOW_MAX_RINGS + 1 - k) / 2) + 1;
    expect(await componentRows(longRoot)).toBe(expected);
  });

  it('29.292 the component read dedupes on (ticket, depth): a 30-ticket clique holds at most 30 * (FLOW_MAX_RINGS + 2) rows (a predecessor column kept ~27,000)', async () => {
    expect(await componentRows(cliqueRoot)).toBeLessThanOrEqual(30 * (FLOW_MAX_RINGS + 2));
    expect((await walkFlow(db.pool, ARGS(cliqueRoot, ama))).read.reached).toBe(30); // control: the whole clique is read
  });
});
