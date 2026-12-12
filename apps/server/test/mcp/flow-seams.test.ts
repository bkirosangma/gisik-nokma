import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as domain from '@gisik-nokma/domain';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { buildDoorWorld, mk, ok, rawEvents } from './helpers/flow-world.js';

/**
 * Seam probes for the Part 5 MCP tools. A failure here names the OWNER of the missing piece:
 * do not build it in this plan, report it to the planner and wait (Global Constraints). Run LOCALLY.
 */
let db: TestDatabase;
beforeAll(async () => { db = await createTestDatabase(); });
afterAll(async () => { await db.drop(); });

describe('SEAM probes (Part 5 T1)', () => {
  it('SEAM S8 (Graph Part 2): the domain exports what the tools import', () => {
    expect(domain.DECISION_TYPE_ID, 'DECISION_TYPE_ID').toBe('decision');
    expect(typeof domain.estimateValueSchema.safeParse, 'estimateValueSchema').toBe('function');
    expect(domain.estimateValueSchema.safeParse(365).success).toBe(true);
    expect(domain.estimateValueSchema.safeParse(366).success).toBe(false);
    for (const f of ['estimate', 'waitForAll', 'reworkEstimate']) expect(domain.BUILTIN_FIELD_IDS as readonly string[], f).toContain(f);
    expect(domain.TICKET_LINK_KINDS as readonly string[]).toContain('leads_to');
  });

  it('SEAM S1/S3 (typed-links T4, Graph Part 2): a labelled leads_to is stored and the links route returns the label and direction', async () => {
    const w = await buildDoorWorld(db, '3751');
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' }); // S8: the Decision seed exists in a new workspace
    const next = await mk(w, w.owner, 'Pitch');
    const [r] = await rawEvents(w, w.owner, [{ entityId: decision, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: next, label: 'Yes' } }]);
    expect(r?.status, `S3: ${r?.reason}`).toBe('committed');
    const res = await w.app.inject({ method: 'GET', url: `/v1/workspaces/${w.workspaceId}/tickets/${decision}/links`, headers: { authorization: `Bearer ${w.owner.sessionToken}` } });
    const rows = res.json<{ links: Array<{ kind: string; direction: string; label?: string | null; ticket: { id: string } }> }>().links;
    expect(rows.find((l) => l.kind === 'leads_to' && l.direction === 'out' && l.ticket.id === next)?.label, 'S1: the links row carries `label`').toBe('Yes');
    // control: the other end sees the same link as incoming, with the label too
    const back = await w.app.inject({ method: 'GET', url: `/v1/workspaces/${w.workspaceId}/tickets/${next}/links`, headers: { authorization: `Bearer ${w.owner.sessionToken}` } });
    expect(back.json<{ links: Array<{ direction: string; label?: string | null }> }>().links.some((l) => l.direction === 'in' && l.label === 'Yes')).toBe(true);
  });

  it('SEAM S2/S3 (Drafts): the ticket detail carries `ticketState.draft` and `key: null`, and a link whose target is a draft takes the `from` form on the draft stream', async () => {
    const w = await buildDoorWorld(db, '3752');
    const draft = domain.newUlid();
    const [created] = await rawEvents(w, w.owner, [{ entityId: draft, type: 'ticket.created', payload: { typeId: 'task', projectId: w.projectId, parentId: null, title: 'A draft', start: 'backlog', draft: true } }]);
    expect(created?.status, `Drafts D2: ${created?.reason}`).toBe('committed');
    const detail = await w.app.inject({ method: 'GET', url: `/v1/workspaces/${w.workspaceId}/tickets/${draft}`, headers: { authorization: `Bearer ${w.owner.sessionToken}` } });
    const read = detail.json<{ key: string | null; ticketState: { draft?: { authorId: string } } }>();
    expect(read.ticketState.draft?.authorId, 'S2 (Drafts T4 G7): `ticketState.draft.authorId`').toBe(w.owner.userId);
    expect(read.key, 'S2: a draft has no key').toBeNull();
    const [linked] = await rawEvents(w, w.owner, [{ entityId: draft, type: 'ticket.link_added', payload: { kind: 'blocks', targetId: draft, from: w.ticketId } }]);
    expect(linked?.status, `S3 (Drafts R42): ${linked?.reason}`).toBe('committed');
    // control: the plain form on the PUBLISHED source's stream, naming the draft, is refused (R43 draft.link-form)
    const [plain] = await rawEvents(w, w.owner, [{ entityId: w.ticketId, type: 'ticket.link_added', payload: { kind: 'relates', targetId: draft } }]);
    expect(plain?.status).toBe('refused');
    expect(plain?.rule).toBe('draft.link-form');
  });
});

describe('SEAM probes (Part 5 T2)', () => {
  it('SEAM S10 (Graph Part 2): the folded ticketState carries outcome and passes after a decision', async () => {
    const w = await buildDoorWorld(db, '3761');
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    const next = await mk(w, w.owner, 'Pitch');
    await rawEvents(w, w.owner, [{ entityId: decision, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: next, label: 'Yes' } }]);
    const [decided] = await rawEvents(w, w.owner, [{ entityId: decision, type: 'ticket.decided', payload: { outcome: 'Yes' } }]);
    expect(decided?.status, `Part 2 DC-4: ${decided?.reason}`).toBe('committed');
    const res = await w.app.inject({ method: 'GET', url: `/v1/workspaces/${w.workspaceId}/tickets/${decision}`, headers: { authorization: `Bearer ${w.owner.sessionToken}` } });
    const state = res.json<{ ticketState: { outcome?: string | null; passes?: unknown[] } }>().ticketState;
    expect(state.outcome, 'S10: ticketState.outcome').toBe('Yes');
    expect(state.passes?.length, 'S10: ticketState.passes').toBe(1);
  });

  it('SEAM S4 (Graph Part 3): the flow route answers every member get_flow reads, nodes in flow order', async () => {
    const w = await buildDoorWorld(db, '3762');
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    const next = await mk(w, w.owner, 'Pitch');
    await rawEvents(w, w.owner, [{ entityId: decision, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: next, label: 'Yes' } }]);
    const res = await w.app.inject({ method: 'GET', url: `/v1/workspaces/${w.workspaceId}/tickets/${decision}/flow`, headers: { authorization: `Bearer ${w.owner.sessionToken}` } });
    expect(res.statusCode, 'S4: the flow route exists').toBe(200);
    const flow = res.json<Record<string, unknown> & { nodes: Array<Record<string, unknown>>; edges: Array<Record<string, unknown>> }>();
    for (const k of ['flowId', 'truncated', 'start', 'end', 'nodes', 'edges', 'autoMoves', 'draftCount']) expect(flow, `S4 flow.${k}`).toHaveProperty(k);
    for (const k of ['id', 'key', 'draft', 'title', 'parentId', 'kind', 'state', 'assigneeId', 'waitForAll', 'estimate', 'reworkEstimate', 'round', 'outcome', 'passes', 'resolution', 'alternates', 'periods', 'planned', 'actual', 'tray', 'notes']) {
      expect(flow.nodes[0], `S4 node.${k}`).toHaveProperty(k);
    }
    for (const k of ['kind', 'from', 'to', 'label', 'loop', 'taken']) expect(flow.edges[0], `S4 edge.${k}`).toHaveProperty(k);
    expect(flow.nodes.map((n) => n['id']), 'S4: the Decision precedes what it leads to (flow order)').toEqual([decision, next]);
    // a ticket in no flow: 200, and its only node is itself (the T5 cases and door rows call the route on unconnected tickets)
    const alone = await mk(w, w.owner, 'Alone');
    const lone = await w.app.inject({ method: 'GET', url: `/v1/workspaces/${w.workspaceId}/tickets/${alone}/flow`, headers: { authorization: `Bearer ${w.owner.sessionToken}` } });
    expect(lone.statusCode, 'S4: an unconnected ticket has a flow of one').toBe(200);
    expect(lone.json<{ nodes: Array<{ id: string }> }>().nodes.map((n) => n.id)).toEqual([alone]);
  });
});

describe('SEAM probes (Part 5 T3)', () => {
  it('SEAM S7 (Graph Part 4): the timeline routes answer the members get_timeline reads, pin as counts', async () => {
    const w = await buildDoorWorld(db, '3771');
    const get = async (url: string) => (await w.app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${w.owner.sessionToken}` } })).json<Record<string, any>>();
    const scope = `ws=${w.workspaceId}&mine=0`;
    const index = await get(`/v1/timeline/index?${scope}`);
    for (const k of ['today', 'items', 'flows', 'tray', 'truncated']) expect(index, `S7 index.${k}`).toHaveProperty(k);
    expect(index['tray'], 'S7 index.tray.count').toHaveProperty('count');
    await ok(w, w.owner, 'update_ticket', { workspaceId: w.workspaceId, ticketId: w.ticketId, startDate: '2026-10-05', dueDate: '2026-10-09' });
    const dated = await get(`/v1/timeline/index?${scope}`);
    const entry = (dated['items'] as Array<Record<string, any>>).find((e) => e['id'] === w.ticketId);
    expect(entry, 'S7: a dated ticket is an index entry').toBeDefined();
    for (const k of ['id', 'key', 'draft', 'kind', 'lane', 'segments', 'pin', 'resolution', 'category', 'flowId']) expect(entry, `S7 entry.${k}`).toHaveProperty(k);
    expect(typeof entry?.['pin'], 'S7: pin rides the index entry as counts {notes, attachments} (TG-11; PR-0 says "true when", the two disagree)').toBe('object');
    expect(entry?.['pin']).toHaveProperty('notes');
    const chunk = await get(`/v1/timeline/chunk?${scope}&from=2026-09-28&to=2026-10-25`);
    const detail = (chunk['items'] as Array<Record<string, any>>).find((e) => e['id'] === w.ticketId);
    for (const k of ['title', 'stateId', 'stateName', 'basis']) expect(detail, `S7 chunk item.${k}`).toHaveProperty(k);
    expect(chunk, 'S7 chunk.nextCursor').toHaveProperty('nextCursor');
    const tray = await get(`/v1/timeline/tray?${scope}`);
    expect(tray, 'S7 tray.items').toHaveProperty('items');
    expect(tray, 'S7 tray.nextCursor').toHaveProperty('nextCursor');
    const first = (tray['items'] as Array<Record<string, any>>)[0];
    for (const k of ['id', 'key', 'title', 'reason']) expect(first, `S7 tray item.${k}`).toHaveProperty(k);
  });
});

describe('SEAM probes (Part 5 T4)', () => {
  it('SEAM S5 + S9 (Graph Part 3 T11): the Decide door previews without writing, records an outcome only on finishStateId null, files the outcome and the finish as one batch as the caller with origin mcp, answers pass and revised, and refuses a stale from with 409', async () => {
    const w = await buildDoorWorld(db, '3781');
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    const yes = await mk(w, w.owner, 'Pitch');
    const no = await mk(w, w.owner, 'Rework');
    await rawEvents(w, w.owner, [
      { entityId: decision, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: yes, label: 'Yes' } },
      { entityId: decision, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: no, label: 'No' } },
      { entityId: decision, type: 'ticket.transitioned', payload: { to: 'todo' } },
      { entityId: decision, type: 'ticket.transitioned', payload: { to: 'doing' } }, // one move from the finished status
    ]);
    const door = (extra: Record<string, unknown>, token = w.owner.token) => w.app.inject({
      method: 'POST', url: `/v1/workspaces/${w.workspaceId}/tickets/${decision}/decide`,
      headers: { authorization: `Bearer ${token}` }, payload: { outcome: 'Yes', from: null, closeStarted: [], ...extra },
    });
    const dry = await door({ dryRun: true });
    expect(dry.statusCode, 'S5: the Decide route exists').toBe(200);
    const plan = dry.json<{ plan: Record<string, unknown> }>().plan;
    for (const k of ['moves', 'hiddenMoves', 'started', 'blocked']) expect(plan, `S5 plan.${k}`).toHaveProperty(k);
    // `blocked` carries {ticketId, reason, sentence} when set (Part 3 T11, ruling P3); the schema in flow-seams.ts fails by naming a missing member
    expect(plan['moves'], 'S5: a move is {ticketId, kind}').toContainEqual({ ticketId: no, kind: 'not-taken' });
    const before = await db.pool.query(`SELECT count(*)::int AS n FROM events WHERE entity_id = $1 AND type = 'ticket.decided'`, [decision]);
    expect(before.rows[0].n, 'S5: a dry run writes nothing').toBe(0);
    const stale = await door({ from: 'Maybe' });
    expect(stale.statusCode, 'S5: a stale from is a 409').toBe(409);
    expect(stale.json<{ rule: string; reason: unknown }>()).toMatchObject({ rule: 'decision.stale-from', reason: expect.any(String) });
    expect((await door({ origin: 'web' })).statusCode, 'S5: the body is closed').toBe(400);
    const badFinish = await door({ finishStateId: 'todo' }); // not a terminal state
    expect(badFinish.statusCode, 'S5: a finishStateId that is not a reachable terminal state').toBe(422);
    expect(badFinish.json<{ rule: string }>().rule).toBe('decision.bad-finish-state');
    const recordOnly = await door({ outcome: 'No', finishStateId: null });
    expect(recordOnly.statusCode, `S5: ${recordOnly.body}`).toBe(200);
    expect(recordOnly.json(), 'S5: null records the outcome only').toEqual({ filed: ['ticket.decided'], pass: 1, revised: null });
    const real = await door({ from: 'No' }); // finishStateId omitted: the first-declared terminal state, one move away
    expect(real.statusCode, `S5: ${real.body}`).toBe(200);
    expect(real.json(), 'S5: the write answers what it filed, the pass and the revision').toEqual({ filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: { from: 'No', to: 'Yes' } });
    // the stranger is answered like any unknown ticket (the door runs the read gate first)
    expect((await door({ dryRun: true }, w.stranger.token)).statusCode, 'S5: a stranger').toBe(404);
    // S9: the batch is the caller's, origin mcp when the bearer is an MCP token (Part 3 T11: authKind)
    const rows = await db.pool.query<{ type: string; origin: string; actor_id: string }>(
      `SELECT type, origin, actor_id FROM events WHERE entity_id = $1 AND type IN ('ticket.decided', 'ticket.transitioned') ORDER BY seq DESC LIMIT 2`, [decision]);
    expect(rows.rows.map((r) => r.type).sort()).toEqual(['ticket.decided', 'ticket.transitioned']);
    expect(rows.rows.every((r) => r.actor_id === w.owner.userId), 'S9: filed as the caller').toBe(true);
    expect(rows.rows.every((r) => r.origin === 'mcp'), 'S9: authKind mcp-token files origin mcp').toBe(true);
  });
});

describe('SEAM probes (Part 5 T5)', () => {
  it('SEAM S6 (Drafts R48-R53): the publish route takes ordered ids, answers keys in order, refuses 409 naming the draft, and files as the caller with origin mcp', async () => {
    const w = await buildDoorWorld(db, '3805');
    const first = await mk(w, w.owner, 'First step', { draft: true });
    const second = await mk(w, w.owner, 'Second step', { draft: true });
    const publish = (ids: string[]) => w.app.inject({
      method: 'POST', url: `/v1/workspaces/${w.workspaceId}/drafts/publish`,
      headers: { authorization: `Bearer ${w.owner.sessionToken}` }, payload: { ticketIds: ids, origin: 'mcp' }, // Drafts T5b decision 8: origin rides the body
    });
    const parent = await mk(w, w.owner, 'Epic', { draft: true, typeId: 'epic' });
    const child = await mk(w, w.owner, 'Child', { draft: true, parentId: parent });
    const refused = await publish([child]);
    expect(refused.statusCode, 'S6: a child ahead of its unpublished parent is a 409').toBe(409);
    expect(refused.json<{ rule: string; ticketId: string; cause: { rule: string; reason: string } }>()).toMatchObject({ rule: 'draft.publish-refused', ticketId: child, cause: { rule: 'draft.parent-unpublished' } });
    const ok2 = await publish([first, second]);
    expect(ok2.statusCode, `S6: ${ok2.body}`).toBe(200);
    expect(ok2.json<{ results: Array<{ ticketId: string; key: string }> }>().results.map((r) => r.ticketId)).toEqual([first, second]);
    const row = await db.pool.query<{ origin: string; actor_id: string }>(`SELECT origin, actor_id FROM events WHERE entity_id = $1 AND type = 'ticket.published'`, [first]);
    expect(row.rows[0], 'S9: the publish door files as the caller').toMatchObject({ actor_id: w.owner.userId, origin: 'mcp' });
  });

  it('SEAM (Graph Part 2): SYSTEM_ACTOR_FLOW is exported for the D2 attribution test', () => {
    expect(typeof domain.SYSTEM_ACTOR_FLOW, 'SYSTEM_ACTOR_FLOW').toBe('string');
  });
});
