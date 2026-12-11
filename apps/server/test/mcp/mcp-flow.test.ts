import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newUlid, SYSTEM_ACTOR_FLOW } from '@gisik-nokma/domain';
import { NOT_A_MEMBER_REASON, PERMISSION_ROLE_RULE } from '../../src/permissions/check-permission.js';
import { applyCommitted, makeCommitted } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { runDoorMatrix } from './helpers/door-matrix.js';
import { buildDoorWorld, callTool, mk, ok, rawEvents, reachableTerminals, until } from './helpers/flow-world.js';

/** Graph Part 5, hosted door. Every call is a `tools/call` on `POST /mcp`. Run LOCALLY. */
let db: TestDatabase;
beforeAll(async () => { db = await createTestDatabase(); });
afterAll(async () => { await db.drop(); });

describe('29.375–29.378 the simple writes through the hosted door', () => {
  it('29.375 29.376 a labelled arrow, a relabel, a loop removed from the right end; every event origin mcp', async () => {
    const w = await buildDoorWorld(db, '3753');
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    const yes = await mk(w, w.owner, 'Pitch');
    const no = await mk(w, w.owner, 'Rework');
    const link = (args: Record<string, unknown>) => ok(w, w.owner, 'link_tickets', { workspaceId: w.workspaceId, kind: 'leads_to', ...args });
    await link({ ticketId: decision, targetId: yes, action: 'add', label: 'Yes' });
    await link({ ticketId: decision, targetId: no, action: 'add', label: 'No' });
    const refused = await callTool(w.app, w.owner.token, 'link_tickets', { workspaceId: w.workspaceId, kind: 'leads_to', ticketId: decision, targetId: w.ticketId, action: 'add' });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain('refused by link.label-required'); // control: the labelled adds above committed
    await link({ ticketId: decision, targetId: yes, action: 'relabel', label: 'Approved' });
    const got = (await ok(w, w.owner, 'get_ticket', { workspaceId: w.workspaceId, ticketId: decision })) as { links: Array<{ kind: string; direction: string; label?: string; ticket: { id: string } }> };
    expect(got.links.find((l) => l.ticket.id === yes)?.label).toBe('Approved');
    expect(got.links.find((l) => l.ticket.id === no)?.label).toBe('No');
    // a loop: yes -> decision as well; removing (yes, decision) must not touch decision -> yes
    await link({ ticketId: yes, targetId: decision, action: 'add' });
    const loop = (await ok(w, w.owner, 'get_ticket', { workspaceId: w.workspaceId, ticketId: decision })) as { links: Array<{ direction: string; ticket: { id: string } }> };
    expect(loop.links.some((l) => l.direction === 'in' && l.ticket.id === yes)).toBe(true); // control for the `false` leg below: the loop's back edge was stored
    await link({ ticketId: yes, targetId: decision, action: 'remove' });
    const after = (await ok(w, w.owner, 'get_ticket', { workspaceId: w.workspaceId, ticketId: decision })) as { links: Array<{ direction: string; ticket: { id: string } }> };
    expect(after.links.some((l) => l.direction === 'out' && l.ticket.id === yes)).toBe(true);
    expect(after.links.some((l) => l.direction === 'in' && l.ticket.id === yes)).toBe(false);
    const origins = await db.pool.query<{ origin: string }>(`SELECT DISTINCT origin FROM events WHERE entity_id = $1 AND type LIKE 'ticket.link_%'`, [decision]);
    expect(origins.rows.map((r) => r.origin)).toEqual(['mcp']);
  });

  it('29.377 29.378 wait-for-all and estimate are claims in the History, attributed to mcp, and clear', async () => {
    const w = await buildDoorWorld(db, '3754');
    const t = await mk(w, w.owner, 'Plan', { estimate: 3 });
    await ok(w, w.owner, 'set_wait_for_all', { workspaceId: w.workspaceId, ticketId: t, value: true });
    await ok(w, w.owner, 'update_ticket', { workspaceId: w.workspaceId, ticketId: t, estimate: 5, reworkEstimate: 2 });
    await ok(w, w.owner, 'set_wait_for_all', { workspaceId: w.workspaceId, ticketId: t, value: false });
    await ok(w, w.owner, 'update_ticket', { workspaceId: w.workspaceId, ticketId: t, estimate: null, reworkEstimate: null });
    const history = (await ok(w, w.owner, 'get_ticket_history', { ticketId: t })) as { events: Array<{ type: string; origin: string; payload: { fieldId?: string; value?: unknown; estimate?: unknown } }> };
    expect(history.events.find((e) => e.type === 'ticket.created')?.payload.estimate).toBe(3);
    const fieldSets = history.events.filter((e) => e.type === 'ticket.field_set').map((e) => [e.payload.fieldId, e.payload.value, e.origin]);
    expect(fieldSets).toEqual([
      ['waitForAll', true, 'mcp'], ['estimate', 5, 'mcp'], ['reworkEstimate', 2, 'mcp'],
      ['waitForAll', null, 'mcp'], ['estimate', null, 'mcp'], ['reworkEstimate', null, 'mcp'],
    ]);
  });

  it('29.375 29.377 door rows: a stranger is answered uniformly, a member may', async () => {
    const w = await buildDoorWorld(db, '3755');
    const NOT_MEMBER = `refused by ${PERMISSION_ROLE_RULE}: ${NOT_A_MEMBER_REASON}`;
    await runDoorMatrix(w, [
      { tool: 'link_tickets', args: (x) => ({ workspaceId: x.workspaceId, ticketId: x.ticketId, targetId: x.secondTicketId, kind: 'leads_to', action: 'add' }), stranger: 'ticket not found or not visible to you', allowed: { caller: 'member', eventType: 'ticket.link_added' } },
      { tool: 'set_wait_for_all', args: (x) => ({ workspaceId: x.workspaceId, ticketId: x.ticketId, value: true }), stranger: NOT_MEMBER, allowed: { caller: 'member', eventType: 'ticket.field_set' } },
    ]);
  });
});

describe('29.380 29.381 get_flow and get_ticket through the hosted door', () => {
  /** Hide a ticket from the world's member: explicit visibility naming the owner alone (the 28.196 precedent; a member sees every project). */
  const hide = async (w: Awaited<ReturnType<typeof buildDoorWorld>>, ticketId: string) => {
    const key = ((await ok(w, w.owner, 'get_ticket', { workspaceId: w.workspaceId, ticketId })) as { key: string }).key;
    await ok(w, w.owner, 'set_visibility', { workspaceId: w.workspaceId, ticketId, mode: 'explicit', userIds: [w.owner.userId], confirm_name: key });
    // the control that the hide worked: the member cannot read it
    expect((await callTool(w.app, w.member.token, 'get_ticket', { workspaceId: w.workspaceId, ticketId })).isError).toBe(true);
  };

  it('29.380 a member who cannot see the Decision sees neither its id nor its arrows; the owner sees both', async () => {
    const w = await buildDoorWorld(db, '3763');
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    await hide(w, decision);
    const visible = await mk(w, w.owner, 'Pitch');
    await ok(w, w.owner, 'link_tickets', { workspaceId: w.workspaceId, ticketId: decision, targetId: visible, kind: 'leads_to', action: 'add', label: 'Yes' });
    const asMember = await ok(w, w.member, 'get_flow', { workspaceId: w.workspaceId, ticketId: visible });
    expect(JSON.stringify(asMember)).not.toContain(decision);
    expect((asMember['nodes'] as Array<{ id: string }>).map((n) => n.id)).toEqual([visible]);
    const asOwner = await ok(w, w.owner, 'get_flow', { workspaceId: w.workspaceId, ticketId: visible });
    expect((asOwner['nodes'] as Array<{ id: string }>).map((n) => n.id)).toEqual([decision, visible]);
    expect((asOwner['edges'] as Array<{ label: string }>)[0]?.label).toBe('Yes');
  });

  it('29.381 get_ticket carries passes after a decision and list_ticket_types lists the Decision', async () => {
    const w = await buildDoorWorld(db, '3764');
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    const next = await mk(w, w.owner, 'Pitch');
    await ok(w, w.owner, 'link_tickets', { workspaceId: w.workspaceId, ticketId: decision, targetId: next, kind: 'leads_to', action: 'add', label: 'Yes' });
    const [decided] = await rawEvents(w, w.owner, [{ entityId: decision, type: 'ticket.decided', payload: { outcome: 'Yes' } }]);
    expect(decided?.status, decided?.reason).toBe('committed');
    const got = (await ok(w, w.owner, 'get_ticket', { workspaceId: w.workspaceId, ticketId: decision })) as { passes: Array<{ pass: number; outcome: string }>; ticketState: Record<string, unknown> };
    expect(got.passes.map((p) => [p.pass, p.outcome])).toEqual([[1, 'Yes']]);
    expect(got.ticketState).not.toHaveProperty('passes');
    expect(got.ticketState['outcome']).toBe('Yes');
    const types = (await ok(w, w.owner, 'list_ticket_types', { workspaceId: w.workspaceId })) as { ticketTypes: Array<{ id: string; rank: number }> };
    expect(types.ticketTypes.find((t) => t.id === 'decision')?.rank).toBe(3);
  });

  // The unit test's fake `ticketState` holds exactly the members `withFlowFacts` strips, so it cannot catch an id Part 2
  // carries somewhere else (Review Focus 3): this reads the REAL detail of a Not-taken step.
  it('29.381 get_ticket on a Not-taken step never carries the id of a Decision the member cannot read; the owner sees it', async () => {
    const w = await buildDoorWorld(db, '3765');
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    await hide(w, decision);
    const yes = await mk(w, w.owner, 'Pitch', { estimate: 3 });
    const no = await mk(w, w.owner, 'Rework');
    await rawEvents(w, w.owner, [
      { entityId: decision, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: yes, label: 'Yes' } },
      { entityId: decision, type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: no, label: 'No' } },
    ]);
    const [decided] = await rawEvents(w, w.owner, [{ entityId: decision, type: 'ticket.decided', payload: { outcome: 'Yes' } }]);
    expect(decided?.status, decided?.reason).toBe('committed');
    // The flow actor's close of the branch not taken. Part 3's settle cascade, which files it, is not on this release yet, so
    // the close is applied as SYSTEM_ACTOR_FLOW the way flow-view.test.ts seeds one (after the ticket's own events).
    const last = async (sql: string, arg: string) => (await db.pool.query<{ n: number }>(sql, [arg])).rows[0]!.n;
    const seq = await last('SELECT COALESCE(MAX(seq), 0)::int AS n FROM events WHERE entity_id = $1', no);
    const workspaceSeq = await last('SELECT COALESCE(MAX(workspace_seq), 0)::int AS n FROM events WHERE workspace_id = $1', w.workspaceId);
    const now = new Date().toISOString();
    await applyCommitted(db.pool, [makeCommitted({
      workspaceId: w.workspaceId, actorId: SYSTEM_ACTOR_FLOW, entity: { kind: 'ticket', id: no }, type: 'ticket.closed', seq: seq + 1, workspaceSeq: workspaceSeq + 1, clientTime: now, serverTime: now,
      payload: { cause: { kind: 'branch-not-taken', decisionTicketId: decision, outcome: 'Yes', pass: 1, decidedBy: w.owner.userId, decisionEventId: newUlid() } },
    })]);
    const read = (who: typeof w.owner) => until('the Not-taken close', async () => {
      const r = await callTool(w.app, who.token, 'get_ticket', { workspaceId: w.workspaceId, ticketId: no });
      return r.isError || !(r.json as { resolution?: unknown }).resolution ? null : r;
    });
    const asOwner = await read(w.owner);
    expect((asOwner.json as { resolution: unknown }).resolution).toMatchObject({ kind: 'not-taken', outcome: 'Yes', pass: 1, decision: { id: decision } }); // control: the owner can read the Decision
    const asMember = await read(w.member);
    // the hidden Decision's branch goes with it (planner ruling 2026-10-06 05:46): no outcome key, where the owner's above keeps it
    const memberResolution = (asMember.json as { resolution: Record<string, unknown> }).resolution;
    expect(memberResolution).toEqual({ kind: 'not-taken', pass: 1, decision: null });
    expect(Object.keys(memberResolution).sort()).toEqual(['decision', 'kind', 'pass']);
    expect(asMember.text).not.toContain(decision); // the WHOLE reply, not just the member this tool knows about
    // the real flow answer parses with passes, a Not-taken resolution, alternates, an estimate and the automatic close in it
    const flow = (await ok(w, w.owner, 'get_flow', { workspaceId: w.workspaceId, ticketId: no })) as {
      nodes: Array<{ id: string; estimate: number | null; passes: unknown[]; resolution: { decisionTicketId: string | null } | null }>;
      autoMoves: Array<{ ticketId: string; kind: string; becauseTicketId: string | null }>;
    };
    expect(flow.nodes.map((n) => n.id).sort()).toEqual([decision, yes, no].sort());
    expect(flow.nodes.find((n) => n.id === decision)?.passes).toHaveLength(1);
    expect(flow.nodes.find((n) => n.id === yes)?.estimate).toBe(3);
    expect(flow.nodes.find((n) => n.id === no)?.resolution?.decisionTicketId).toBe(decision);
    expect(flow.autoMoves).toContainEqual(expect.objectContaining({ ticketId: no, kind: 'branch-not-taken', becauseTicketId: decision }));
    // and the member's flow from the same step: the Decision is a hole, so its id is nowhere
    const memberFlow = await ok(w, w.member, 'get_flow', { workspaceId: w.workspaceId, ticketId: no });
    expect(JSON.stringify(memberFlow)).not.toContain(decision);
  });
});

describe('29.382 29.383 get_timeline through the hosted door', () => {
  it('29.382 a dated ticket is an item with a planned segment, an undated one is in the tray, the window is explicit', async () => {
    const w = await buildDoorWorld(db, '3772');
    await ok(w, w.owner, 'update_ticket', { workspaceId: w.workspaceId, ticketId: w.ticketId, startDate: '2026-10-05', dueDate: '2026-10-09' });
    const out = (await ok(w, w.owner, 'get_timeline', { workspaceId: w.workspaceId, from: '2026-10-01', to: '2026-10-31', includeTray: true })) as {
      items: Array<{ id: string; segments: Array<{ start: string; end: string }>; pin: { notes: number } }>; tray: Array<{ id: string; reason: string }>; trayCount: number;
    };
    const item = out.items.find((i) => i.id === w.ticketId);
    expect(item?.segments.some((s) => s.start <= '2026-10-09' && s.end >= '2026-10-05')).toBe(true);
    expect(item?.pin).toEqual({ notes: 0, attachments: 0 });
    expect(out.tray.map((t) => t.id)).toContain(w.secondTicketId);
    expect(out.trayCount).toBeGreaterThanOrEqual(1);
    const wide = await callTool(w.app, w.owner.token, 'get_timeline', { workspaceId: w.workspaceId, from: '2026-01-01', to: '2026-12-31' }); // control: refused, same call narrowed above
    expect(wide.isError).toBe(true);
    expect(wide.text).toContain('the window is 365 days'); // refused for the window, not for anything else
  });

  it('29.383 a stranger is answered uniformly; another author\'s draft is absent, the author sees theirs with key null', async () => {
    const w = await buildDoorWorld(db, '3773');
    const draft = await mk(w, w.owner, 'My draft', { draft: true });
    await ok(w, w.owner, 'update_ticket', { workspaceId: w.workspaceId, ticketId: draft, startDate: '2026-10-12', dueDate: '2026-10-14' });
    const args = { workspaceId: w.workspaceId, from: '2026-10-01', to: '2026-10-31' };
    const mine = (await ok(w, w.owner, 'get_timeline', args)) as { items: Array<{ id: string; key: string | null }> };
    expect(mine.items.find((i) => i.id === draft)).toMatchObject({ key: null });
    const theirs = (await ok(w, w.member, 'get_timeline', args)) as { items: Array<{ id: string }> };
    expect(JSON.stringify(theirs)).not.toContain(draft);
    const stranger = await callTool(w.app, w.stranger.token, 'get_timeline', args);
    expect(stranger.isError).toBe(true);
    expect(stranger.text).toBe('workspace not found or not visible to you');
  });
});

describe('29.384 29.385 29.386 resolve_decision through the hosted door', () => {
  const world = async (tail: string) => {
    const w = await buildDoorWorld(db, tail, { settler: true }); // the settle cascade closes the branch not taken (Part 3 T16)
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    const yes = await mk(w, w.owner, 'Pitch');
    const no = await mk(w, w.owner, 'Rework');
    const link = (targetId: string, label: string) => ok(w, w.owner, 'link_tickets', { workspaceId: w.workspaceId, ticketId: decision, targetId, kind: 'leads_to', action: 'add', label });
    await link(yes, 'Yes');
    await link(no, 'No');
    return { w, decision, yes, no };
  };
  const state = async (w: Awaited<ReturnType<typeof buildDoorWorld>>, ticketId: string) =>
    (await ok(w, w.owner, 'get_ticket', { workspaceId: w.workspaceId, ticketId })) as { key: string; ticketState: { stateId: string; outcome?: string | null }; resolution?: { kind: string; outcome: string; decision: { id: string } | null }; passes?: Array<{ pass: number; outcome: string | null; revisions: unknown[] }> };

  it('29.384 29.386 a branch: the preview names what would close and writes nothing; the key writes through the door; the flow closes the other branch Not taken', async () => {
    const { w, decision, yes, no } = await world('3791');
    await ok(w, w.owner, 'transition_ticket', { workspaceId: w.workspaceId, ticketId: decision, to: 'todo' });
    await ok(w, w.owner, 'transition_ticket', { workspaceId: w.workspaceId, ticketId: decision, to: 'doing' });
    expect(await reachableTerminals(w, decision), '29.384 needs one reachable terminal state in the Decision workflow (DC-3 seed)').toEqual(['done']); // precondition (planner ruling 2026-10-04)
    const key = (await state(w, decision)).key;
    const preview = (await ok(w, w.owner, 'resolve_decision', { workspaceId: w.workspaceId, ticketId: decision, outcome: 'Yes' })) as { preview?: boolean; tickets: Array<{ key: string | null; move: string }> };
    expect(preview.preview).toBe(true);
    expect(preview.tickets).toContainEqual(expect.objectContaining({ key: (await state(w, no)).key, move: 'closed-not-taken' })); // named through the caller's flow read
    expect((await state(w, decision)).ticketState.outcome ?? null).toBeNull(); // the preview wrote nothing
    const lower = (await ok(w, w.owner, 'resolve_decision', { workspaceId: w.workspaceId, ticketId: decision, outcome: 'Yes', confirm_name: key.toLowerCase() })) as { preview?: boolean };
    expect(lower.preview).toBe(true); // control: only the exact key writes
    const written = (await ok(w, w.owner, 'resolve_decision', { workspaceId: w.workspaceId, ticketId: decision, outcome: 'Yes', confirm_name: key })) as { filed: string[]; pass: number; revised: { from: string | null; to: string | null } | null; cascade: string; finish: { closed: boolean } };
    expect(written).toMatchObject({ filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: null, cascade: 'pending', finish: { closed: true } });
    const after = await state(w, decision);
    expect(after.ticketState.stateId).toBe('done');
    expect(after.ticketState.outcome).toBe('Yes'); // control for the `?? null` leg above: the member is read where Part 2 folds it
    expect(after.passes?.map((p) => [p.pass, p.outcome])).toEqual([[1, 'Yes']]);
    const notTaken = await until('the flow closing the other branch', async () => {
      const t = await state(w, no);
      return t.resolution?.kind === 'not-taken' ? t : null;
    });
    expect(notTaken.resolution).toMatchObject({ kind: 'not-taken', outcome: 'Yes', decision: { id: decision } });
    expect((await state(w, yes)).resolution).toBeUndefined(); // the chosen branch is not touched
  });

  it('29.385 a revision is recorded as one and a clear removes the outcome; every decided event is the caller\'s, origin mcp', async () => {
    const { w, decision } = await world('3792');
    // close: false sends finishStateId null: the Decide door records the outcome only, the Decision stays unfinished and nothing else moves
    const call = (args: Record<string, unknown>) => ok(w, w.owner, 'resolve_decision', { workspaceId: w.workspaceId, ticketId: decision, close: false, ...args });
    const key = (await state(w, decision)).key;
    expect(await call({ outcome: 'Yes' })).toMatchObject({ filed: ['ticket.decided'], pass: 1, revised: null, cascade: 'none', finish: { closed: false, why: 'close-not-requested' } });
    expect((await state(w, decision)).passes).toHaveLength(1);
    expect(await call({ outcome: 'No' })).toMatchObject({ pass: 1, revised: { from: 'Yes', to: 'No' } }); // the door's own answer
    const mid = await state(w, decision);
    expect(mid.ticketState.outcome).toBe('No');
    expect(mid.passes?.[0]?.revisions).toHaveLength(1);
    await call({ outcome: null, confirm_name: key }); // a clear, through the same door
    expect((await state(w, decision)).ticketState.outcome ?? null).toBeNull();
    const rows = await db.pool.query<{ origin: string; actor_id: string }>(`SELECT DISTINCT origin, actor_id FROM events WHERE entity_id = $1 AND type = 'ticket.decided'`, [decision]);
    expect(rows.rows).toEqual([{ origin: 'mcp', actor_id: w.owner.userId }]); // one door, origin by authKind (S9)
  });

  it('29.386 door rows: a stranger is answered uniformly; a member may decide', async () => {
    const { w, decision } = await world('3793');
    // close: false records the outcome only (finishStateId null), so nothing moves and no key is asked for
    await runDoorMatrix(w, [
      { tool: 'resolve_decision', args: () => ({ workspaceId: w.workspaceId, ticketId: decision, outcome: 'Yes', close: false }), stranger: 'ticket not found or not visible to you', allowed: { caller: 'member', eventType: 'ticket.decided' } },
    ]);
  });
});

describe('29.387 29.388 29.389 publish_flow and rule D2 through the hosted door', () => {
  const ticketOf = async (w: Awaited<ReturnType<typeof buildDoorWorld>>, ticketId: string) =>
    (await ok(w, w.owner, 'get_ticket', { workspaceId: w.workspaceId, ticketId })) as {
      key: string | null; draft?: boolean; ticketState: { stateId: string; outcome?: string | null }; resolution?: { kind: string }; links: Array<{ direction: string; ticket: { id: string } }>;
    };

  it('29.387 a preview writes nothing; the confirmed publish gives consecutive keys in flow order and re-files the link; a retry has nothing to publish', async () => {
    const w = await buildDoorWorld(db, '3801');
    const first = await mk(w, w.owner, 'First step', { draft: true });
    const second = await mk(w, w.owner, 'Second step', { draft: true });
    await ok(w, w.owner, 'link_tickets', { workspaceId: w.workspaceId, ticketId: first, targetId: second, kind: 'leads_to', action: 'add' });
    const preview = (await ok(w, w.owner, 'publish_flow', { workspaceId: w.workspaceId, ticketId: second })) as { preview: boolean; drafts: Array<{ title: string }> };
    expect(preview.preview).toBe(true);
    expect(preview.drafts.map((d) => d.title)).toEqual(['First step', 'Second step']);
    expect((await ticketOf(w, first)).draft).toBe(true); // the preview wrote nothing
    const done = (await ok(w, w.owner, 'publish_flow', { workspaceId: w.workspaceId, ticketId: second, confirm: true })) as { count: number; published: Array<{ ticketId: string; key: string }> };
    expect(done.published.map((p) => p.ticketId)).toEqual([first, second]);
    const n = (key: string) => Number(key.split('-').pop());
    expect(n(done.published[1]!.key)).toBe(n(done.published[0]!.key) + 1); // consecutive, in flow order
    const after = await ticketOf(w, first);
    expect(after.draft ?? false).toBe(false);
    expect(after.links.some((l) => l.direction === 'out' && l.ticket.id === second)).toBe(true);
    const again = await ok(w, w.owner, 'publish_flow', { workspaceId: w.workspaceId, ticketId: second, confirm: true });
    expect(again).toMatchObject({ nothingToPublish: true });
    const row = await db.pool.query<{ origin: string; actor_id: string }>(`SELECT origin, actor_id FROM events WHERE entity_id = $1 AND type = 'ticket.published'`, [first]);
    expect(row.rows).toEqual([{ origin: 'mcp', actor_id: w.owner.userId }]);
  });

  it('29.387 a child under a draft parent outside the flow is refused naming the draft, nothing is published; publishing the parent first succeeds', async () => {
    const w = await buildDoorWorld(db, '3803');
    const parent = await mk(w, w.owner, 'Epic', { draft: true, typeId: 'epic' });
    const child = await mk(w, w.owner, 'Child', { draft: true, parentId: parent });
    const refused = await callTool(w.app, w.owner.token, 'publish_flow', { workspaceId: w.workspaceId, ticketId: child, confirm: true });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain('refused by draft.parent-unpublished');
    expect(refused.text).toContain('draft "Child", nothing was published');
    expect((await ticketOf(w, child)).draft).toBe(true);
    await ok(w, w.owner, 'publish_flow', { workspaceId: w.workspaceId, ticketId: parent, confirm: true }); // control: the same child now publishes
    expect(await ok(w, w.owner, 'publish_flow', { workspaceId: w.workspaceId, ticketId: child, confirm: true })).toMatchObject({ count: 1 });
  });

  it('29.388 rule D2: every write is the caller\'s with origin mcp, the flow\'s moves are the flow actor\'s, and each can be undone', async () => {
    const w = await buildDoorWorld(db, '3802', { settler: true });
    const decision = await mk(w, w.owner, 'Client decides', { typeId: 'decision' });
    const yes = await mk(w, w.owner, 'Pitch');
    const no = await mk(w, w.owner, 'Rework');
    const link = (args: Record<string, unknown>) => ok(w, w.owner, 'link_tickets', { workspaceId: w.workspaceId, kind: 'leads_to', ...args });
    await link({ ticketId: decision, targetId: yes, action: 'add', label: 'Yes' });
    await link({ ticketId: decision, targetId: no, action: 'add', label: 'No' });
    await ok(w, w.owner, 'set_wait_for_all', { workspaceId: w.workspaceId, ticketId: yes, value: true });
    await ok(w, w.owner, 'update_ticket', { workspaceId: w.workspaceId, ticketId: yes, estimate: 3 });
    // undo each, in the same ledger
    await ok(w, w.owner, 'set_wait_for_all', { workspaceId: w.workspaceId, ticketId: yes, value: false });
    await ok(w, w.owner, 'update_ticket', { workspaceId: w.workspaceId, ticketId: yes, estimate: null });
    await link({ ticketId: decision, targetId: no, action: 'relabel', label: 'Nope' });
    await link({ ticketId: decision, targetId: no, action: 'remove' });
    await link({ ticketId: decision, targetId: no, action: 'add', label: 'No' });
    const key = (await ticketOf(w, decision)).key!;
    await ok(w, w.owner, 'transition_ticket', { workspaceId: w.workspaceId, ticketId: decision, to: 'todo' });
    await ok(w, w.owner, 'transition_ticket', { workspaceId: w.workspaceId, ticketId: decision, to: 'doing' });
    expect(await reachableTerminals(w, decision), '29.388 needs one reachable terminal state in the Decision workflow (DC-3 seed)').toEqual(['done']); // precondition (planner ruling 2026-10-04)
    // finished through the Decide door (one move to Done): only a finished Decision settles its branches (Part 2)
    await ok(w, w.owner, 'resolve_decision', { workspaceId: w.workspaceId, ticketId: decision, outcome: 'Yes', confirm_name: key });
    await until('the flow closing the branch not taken', async () => ((await ticketOf(w, no)).resolution?.kind === 'not-taken' ? true : null));
    const moves = await db.pool.query<{ actor_id: string; origin: string }>(`SELECT actor_id, origin FROM events WHERE entity_id = $1 AND type = 'ticket.transitioned'`, [no]);
    expect(moves.rows.length).toBeGreaterThan(0);
    expect(moves.rows.every((r) => r.actor_id === SYSTEM_ACTOR_FLOW && r.origin === 'server')).toBe(true); // never the caller
    // the undo of a decision: clearing returns the Not-taken ticket to Backlog (PS-5 rule 6)
    await ok(w, w.owner, 'resolve_decision', { workspaceId: w.workspaceId, ticketId: decision, outcome: null, confirm_name: key });
    await until('the Not-taken ticket back in Backlog', async () => {
      const t = await ticketOf(w, no);
      return t.ticketState.stateId === 'backlog' && t.resolution === undefined ? true : null;
    });
    const mine = await db.pool.query<{ origin: string }>(
      `SELECT DISTINCT origin FROM events WHERE workspace_id = $1 AND actor_id = $2 AND type IN ('ticket.link_added','ticket.link_removed','ticket.field_set','ticket.decided')`,
      [w.workspaceId, w.owner.userId],
    );
    expect(mine.rows.map((r) => r.origin)).toEqual(['mcp']);
    const history = (await ok(w, w.owner, 'get_ticket_history', { ticketId: decision })) as { events: Array<{ type: string; origin: string }> };
    expect(history.events.filter((e) => e.type === 'ticket.decided').map((e) => e.origin)).toEqual(['mcp', 'mcp']); // the choice and its clear are both still there
    // the wait-for-all and estimate undos: each act AND its undo are in the History (off files null, a clear files null)
    const yesHistory = (await ok(w, w.owner, 'get_ticket_history', { ticketId: yes })) as { events: Array<{ type: string; payload: { fieldId?: string; value?: unknown } }> };
    const sets = yesHistory.events.filter((e) => e.type === 'ticket.field_set').map((e) => [e.payload.fieldId, e.payload.value]);
    expect(sets).toEqual(expect.arrayContaining([['waitForAll', true], ['estimate', 3], ['waitForAll', null], ['estimate', null]]));
  });

  it('29.389 door rows: one uniform sentence for a stranger on each read, a member may', async () => {
    const w = await buildDoorWorld(db, '3804');
    await runDoorMatrix(w, [
      { tool: 'get_flow', args: (x) => ({ workspaceId: x.workspaceId, ticketId: x.ticketId }), stranger: 'ticket not found or not visible to you', allowed: { caller: 'member' } },
      { tool: 'get_timeline', args: (x) => ({ workspaceId: x.workspaceId }), stranger: 'workspace not found or not visible to you', allowed: { caller: 'member' } },
      { tool: 'publish_flow', args: (x) => ({ workspaceId: x.workspaceId, ticketId: x.ticketId }), stranger: 'ticket not found or not visible to you', allowed: { caller: 'member' } },
    ]);
  });
});
