import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  applyTicketEvent, domainRegistry, GRAPH_EDGE_KINDS, flowCauseSchema, makeEnvelope, newUlid, NOTIFICATION_KINDS,
  notificationPayloadSchemaByKind, SYSTEM_ACTOR_FLOW, TICKET_EVENT_TYPES, ticketDecidedPayload,
  type EventEnvelope, type PublishedWorkflowDef, type TicketStateDeps, type TicketTypeDef,
} from '@gisik-nokma/domain';
import { buildMemoryContext, evaluateEvent } from '@gisik-nokma/rule-engine';
import { buildServerGates, makeDecisionGates } from '../../src/gates/index.js';
import { payloadIds } from '../../src/purge/check-purged.js';
import { BOOTSTRAP_BACKFILL_TYPES } from '../../src/sync/sync-routes.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const text = (path: string) => readFileSync(join(ROOT, path), 'utf8');
/** Throws unless the file names every token. */
function mentions(path: string, ...tokens: string[]): void {
  const missing = tokens.filter((t) => !text(path).includes(t));
  if (missing.length > 0) throw new Error(`${path} does not mention ${missing.join(', ')}`);
}
/** Tracked files under `paths` containing `needle`; `git grep` exits 1 on no match. */
function filesWith(needle: string, ...paths: string[]): string[] {
  try { return execFileSync('git', ['grep', '-l', '-F', needle, '--', ...paths], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean); }
  catch { return []; }
}

type Row = { id: string; place: string; check: () => void | Promise<void> };
async function failures(rows: readonly Row[]): Promise<string[]> {
  const out: string[] = [];
  for (const r of rows) {
    try { await r.check(); } catch (e) { out.push(`${r.id} (${r.place}): ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`); }
  }
  return out;
}

// ---- fixtures: one workflow, a Task and a Decision ----
const WS = '01J9GWS0000000000000000000';
const PROJECT = '01J9GPRJ000000000000000000';
const WF: PublishedWorkflowDef = {
  id: 'wf-basic', version: 1, name: 'Basic', initialStateId: 'todo',
  states: [{ id: 'todo', name: 'To do', category: 'open' }, { id: 'doing', name: 'Doing', category: 'active' }, { id: 'done', name: 'Done', category: 'terminal' }],
  transitions: [{ from: '*', to: 'todo', rules: [] }, { from: '*', to: 'doing', rules: [] }, { from: '*', to: 'done', rules: [] }],
};
const TYPES: Record<string, TicketTypeDef> = {
  task: { id: 'task', name: 'Task', icon: 'check', rank: 3, workflowId: 'wf-basic', fields: [] },
  decision: { id: 'decision', name: 'Decision', icon: 'diamond', rank: 3, workflowId: 'wf-basic', fields: [] },
};
const deps: TicketStateDeps = { getTicketType: (id) => TYPES[id], getWorkflow: (id) => (id === 'wf-basic' ? WF : undefined) };
const USER = newUlid();
const [DEC, TASK, TGT] = [newUlid(), newUlid(), newUlid()];
const ev = (type: string, entity: string, payload: object, actorId: string = USER): EventEnvelope =>
  makeEnvelope({ type, workspaceId: WS, actorId, entity: { kind: 'ticket', id: entity }, payload });
const born = (id: string, typeId: string) => ev('ticket.created', id, { typeId, projectId: PROJECT, parentId: null, title: `t ${typeId}` });
const cause = (kind: 'reopened-by-flow' | 'branch-not-taken') => ({ kind, decisionTicketId: DEC, outcome: 'Yes', pass: 1, decidedBy: USER, decisionEventId: newUlid() });
const world = (...more: EventEnvelope[]) => buildMemoryContext([WF], [
  ...Object.values(TYPES).map((def) => makeEnvelope({ type: 'ticket-type.defined', workspaceId: WS, entity: { kind: 'ticket-type', id: def.id }, payload: def })),
  born(DEC, 'decision'), born(TASK, 'task'), born(TGT, 'task'),
  ev('ticket.link_added', DEC, { kind: 'leads_to', targetId: TGT, label: 'Yes' }), ...more]);
const ruleOf = async (env: EventEnvelope, ctx: ReturnType<typeof world>) => { const v = await evaluateEvent(env, ctx); return v.refused ? v.rule : null; };

let db: TestDatabase;
beforeAll(async () => { db = await createTestDatabase(); });
afterAll(async () => { await db.drop(); });
const columns = async (table: string) => (await db.pool.query('SELECT column_name FROM information_schema.columns WHERE table_name = $1', [table])).rows.map((r) => r.column_name as string);
const insertNotification = (kind: string) => db.pool.query(
  "INSERT INTO notifications (id, user_id, workspace_id, kind, dedupe_key, payload) VALUES ($1, $2, $3, $4, $5, '{}')", [newUlid(), USER, WS, kind, `k:${newUlid()}`]);
const insertPrefs = (kinds: string[]) => db.pool.query('INSERT INTO user_notification_preferences (user_id, muted_kinds, updated_at) VALUES ($1, $2::text[], now())', [newUlid(), kinds]);

const ROWS: Row[] = [
  { id: '8.4-01', place: 'vocabulary.ts', check: () => {
    expect(domainRegistry.get('ticket.decided', 1)?.entityKind).toBe('ticket');
    expect(ticketDecidedPayload.safeParse({ outcome: 'Yes' }).success).toBe(true);
    expect(ticketDecidedPayload.safeParse({ outcome: 'Yes', extra: 1 }).success).toBe(false); // strict (DC-4)
    for (const k of ['reopened-by-flow', 'branch-not-taken'] as const) expect(flowCauseSchema.safeParse(cause(k)).success).toBe(true);
  } },
  { id: '8.4-02', place: 'ticket-state.ts fold', check: () => {
    expect((TICKET_EVENT_TYPES as readonly string[]).includes('ticket.decided')).toBe(true);
    let s = applyTicketEvent(undefined, born(DEC, 'decision'), deps);
    s = applyTicketEvent(s, ev('ticket.link_added', DEC, { kind: 'leads_to', targetId: TGT, label: 'Yes' }), deps);
    s = applyTicketEvent(s, ev('ticket.transitioned', DEC, { to: 'doing' }), deps);
    s = applyTicketEvent(s, ev('ticket.decided', DEC, { outcome: 'Yes' }), deps);
    expect(s.links?.[0]?.label).toBe('Yes');
    expect(s.outcome).toBe('Yes');
    expect(s.passes).toHaveLength(1);
    expect(s.periods).toHaveLength(1);
    s = applyTicketEvent(s, ev('ticket.transitioned', DEC, { to: 'todo', cause: cause('reopened-by-flow') }, SYSTEM_ACTOR_FLOW), deps);
    expect(s.rounds).toBe(2);
    const parked = applyTicketEvent(applyTicketEvent(undefined, born(TASK, 'task'), deps), ev('ticket.closed', TASK, { cause: cause('branch-not-taken') }, SYSTEM_ACTOR_FLOW), deps);
    expect(parked.closed?.cause?.kind).toBe('branch-not-taken');
  } },
  { id: '8.4-03', place: 'sync-routes.ts BOOTSTRAP_BACKFILL_TYPES', check: () => {
    // Contract decision 1: decided FOLDS, so it is in exactly one of the two lists, and it is the fold list.
    expect((BOOTSTRAP_BACKFILL_TYPES as readonly string[]).includes('ticket.decided')).toBe(false);
    // `ticket.decided` is in the XOR loop too: dropped from TICKET_EVENT_TYPES it is in NEITHER list and this row is named
    // (without it, the row only checked the backfill list, and the Step 4 mutation named 8.4-02 alone).
    for (const t of ['ticket.decided', 'ticket.link_added', 'ticket.transitioned', 'ticket.closed', 'ticket.reopened']) {
      expect((TICKET_EVENT_TYPES as readonly string[]).includes(t) !== (BOOTSTRAP_BACKFILL_TYPES as readonly string[]).includes(t)).toBe(true);
    }
  } },
  { id: '8.4-04', place: 'rule-engine evaluate.ts, checks, harness', check: async () => {
    expect(await ruleOf(ev('ticket.decided', TASK, { outcome: 'Yes' }), world())).toBe('decision.not-a-decision');
    expect(await ruleOf(ev('ticket.decided', DEC, { outcome: 'Yes' }), world())).toBeNull();          // control: a Decision with that branch
    // The close door asks `close-requires-terminal` first, so the Decision sits in its terminal state before it is closed.
    const finished = ev('ticket.transitioned', DEC, { to: 'done' });
    expect(await ruleOf(ev('ticket.closed', DEC, {}), world(finished))).toBe('decision.outcome-required');
    expect(await ruleOf(ev('ticket.closed', DEC, {}), world(finished, ev('ticket.decided', DEC, { outcome: 'Yes' })))).not.toBe('decision.outcome-required');
    expect(await ruleOf(ev('ticket.transitioned', DEC, { to: 'todo', cause: cause('reopened-by-flow') }), world())).toBe('cause.forged');
    expect(await ruleOf(ev('ticket.transitioned', DEC, { to: 'todo', cause: cause('reopened-by-flow') }, SYSTEM_ACTOR_FLOW), world())).not.toBe('cause.forged');
    // The fixture harness only takes ticket-type/created/transitioned/... as prior events (harness.ts:554), so the Decision rules
    // are pinned by the TypeScript suites that build a memory context, not by fixtures.
    mentions('packages/rule-engine/test/decision.test.ts', 'decision.not-a-decision', 'decision.outcome-required');
    mentions('packages/rule-engine/test/flow-cause.test.ts', 'cause.forged');
  } },
  { id: '8.4-05', place: 'precheck.ts', check: () => mentions('packages/app-core/src/precheck.ts', 'ticket.decided') },
  // A text check on purpose: the permission door is kind-based (check-permission.ts `env.entity.kind !== 'ticket'`), so there is no `ticket.decided` token there to grep; it inherits
  // `ticket.field_set`'s answer, and the T5 case 29.135 in check-visibility-permission.test.ts pins the behaviour.
  { id: '8.4-06', place: 'check-permission.ts (kind-level; pinned by 29.135)', check: () => mentions('apps/server/test/permissions/check-visibility-permission.test.ts', "29.135 ticket.decided has ticket.field_set's right", "'ticket.decided'", "'ticket.field_set'") },
  { id: '8.4-07', place: 'history-copy.ts', check: () => mentions('packages/app-core/src/views/history-copy.ts', 'ticket.decided', 'Decision revised', 'reopened-by-flow', 'branch-not-taken', 'led-to') },
  { id: '8.4-08', place: 'redactedPayload (ticket-tools.ts)', check: () => mentions('packages/mcp-server/src/tools/ticket-tools.ts', 'sourceTicketId', 'decisionTicketId', 'closeStarted', 'triggeredBy') },
  { id: '8.4-09', place: 'fanout.ts', check: () => mentions('apps/server/src/notifications/fanout.ts', 'ticket.decided', 'flow-ready', 'flow-reopened') },
  { id: '8.4-10', place: 'flow listeners, sweep, app.ts', check: () => {
    mentions('apps/server/src/flow/promote.ts', 'createFlowPromoter');
    mentions('apps/server/src/flow/settle.ts', 'createFlowSettler');
    mentions('apps/server/src/flow/sweep.ts', 'runFlowSweep');
    mentions('apps/server/src/app.ts', 'createFlowPromoter', 'createFlowSettler');
  } },
  { id: '8.4-11', place: 'gates/ (decision-gates.ts, index.ts)', check: () => {
    // T16's names: `makeDecisionGates()` returns [closeStartedGate, cascadeOnDecidedGate, cascadeOnTransitionGate] and
    // `buildServerGates()` spreads it. Asserted through the imports, not a token count: no other gate inspects `ticket.decided`.
    expect(makeDecisionGates().map((g) => g.eventType)).toEqual(['ticket.decided', 'ticket.decided', 'ticket.transitioned']);
    expect(buildServerGates().filter((g) => g.eventType === 'ticket.decided')).toHaveLength(2); // registered
  } },
  { id: '8.4-12', place: 'projections: new columns', check: async () => {
    expect(await columns('proj_tickets')).toEqual(expect.arrayContaining(['outcome', 'passes', 'periods', 'rounds', 'started_at', 'ended_at', 'closed_cause']));
    expect(await columns('proj_ticket_links')).toContain('label');
    mentions('apps/server/src/projections/tickets.ts', 'closed_cause', 'periods'); // rebuild == live is pinned by T5/T9 (verifyProjections)
  } },
  { id: '8.4-13', place: 'purge/check-purged.ts payloadIds', check: () => {
    const [a, b, c] = [newUlid(), newUlid(), newUlid()];
    // [kind, id] pairs: the purge check refuses by KIND, so a cause id filed as a 'project' would pass an id-only probe.
    expect(payloadIds('ticket.transitioned', { to: 'todo', cause: { kind: 'led-to', sourceTicketId: a, triggeredBy: USER } })).toContainEqual(['ticket', a]);
    expect(payloadIds('ticket.transitioned', { to: 'todo', cause: cause('reopened-by-flow') })).toContainEqual(['ticket', DEC]);
    expect(payloadIds('ticket.closed', { cause: cause('branch-not-taken') })).toContainEqual(['ticket', DEC]);
    expect(payloadIds('ticket.decided', { outcome: 'Yes', closeStarted: [b, c] })).toEqual(expect.arrayContaining([['ticket', b], ['ticket', c]]));
    // control: a choice that starts nothing names no ticket (the old `not.toContain(b)` could not fail: b was not in that payload)
    expect(payloadIds('ticket.decided', { outcome: 'Yes' })).toEqual([]);
  } },
  { id: '8.4-14', place: 'sync-client replica.ts', check: () => {
    mentions('packages/sync-client/src/replica/replica.ts', 'FOLDING_TICKET_TYPES: readonly string[] = TICKET_EVENT_TYPES');
    expect(text('packages/sync-client/src/replica/replica.ts').includes("'ticket.decided'")).toBe(false); // derived, never a retyped list
  } },
  { id: '8.4-15', place: 'mobile editor-html.generated.ts', check: () => mentions('apps/mobile/src/editor/editor-html.generated.ts', 'ticket.decided', 'leads_to') },
  { id: 'NT3-01', place: 'domain notifications.ts', check: () => {
    for (const k of ['flow-ready', 'flow-reopened'] as const) {
      expect((NOTIFICATION_KINDS as readonly string[]).includes(k)).toBe(true);
      expect(notificationPayloadSchemaByKind[k].safeParse({}).success).toBe(false); // strict schema present, not z.any()
    }
    const base = { ticketId: TASK, ticketTitle: 'Pitch', eventId: newUlid(), clientTime: '2026-10-03T10:00:00.000Z', serverTime: '2026-10-03T10:00:00.000Z' };
    expect(notificationPayloadSchemaByKind['flow-ready'].safeParse({ ...base, becauseTicketId: null, becauseTitle: null, label: null }).success).toBe(true);
    expect(notificationPayloadSchemaByKind['flow-ready'].safeParse({ ...base, becauseTicketId: null, becauseTitle: null, label: null, extra: 1 }).success).toBe(false);
    expect(notificationPayloadSchemaByKind['flow-reopened'].safeParse({ ...base, decisionTicketId: DEC, decisionTitle: 'Go?', outcome: 'Yes', pass: 2, toBacklog: false }).success).toBe(true);
    expect(notificationPayloadSchemaByKind['flow-reopened'].safeParse({ ...base, decisionTicketId: DEC, decisionTitle: 'Go?', outcome: 'Yes', pass: 2, toBacklog: false, extra: 1 }).success).toBe(false); // strict too
  } },
  { id: 'NT3-02', place: 'notifications_kind_check', check: async () => {
    await insertNotification('flow-ready'); await insertNotification('flow-reopened');
    await expect(insertNotification('not-a-kind')).rejects.toMatchObject({ code: '23514' });  // control: still closed
  } },
  { id: 'NT3-03', place: 'muted_kinds check', check: async () => {
    await insertPrefs(['flow-ready', 'flow-reopened']);
    await expect(insertPrefs(['not-a-kind'])).rejects.toMatchObject({ code: '23514' });
  } },
  { id: 'NT3-04', place: 'inbox format.ts, icons.tsx', check: () => { for (const f of ['format.ts', 'icons.tsx']) mentions(`packages/app-core/src/inbox/${f}`, 'flow-ready', 'flow-reopened'); } },
  { id: 'NT3-05', place: 'notifications-section.tsx', check: () => mentions('packages/app-core/src/account/notifications-section.tsx', 'A ticket is ready to start', 'A ticket was reopened by a flow') },
  { id: 'NT3-06', place: 'fanout.ts arms', check: () => mentions('apps/server/src/notifications/fanout.ts', 'flow-ready', 'flow-reopened') },
  { id: 'NT3-07', place: 'pinned kind lists in tests', check: () => {
    for (const f of ['packages/domain/test/notifications.test.ts', 'packages/domain/test/notification-preferences.test.ts']) mentions(f, 'flow-ready', 'flow-reopened');
  } },
  { id: 'NT3-08', place: 'mobile bundle', check: () => mentions('apps/mobile/src/editor/editor-html.generated.ts', 'flow-ready', 'flow-reopened') },
  // The Knowledge Graph release (main, 2026-12-08) added readers of link and ticket events. Cross-check, 2026-12-10: the graph
  // view reads `proj_ticket_links` by an explicit kind list and `leads_to` is deliberately NOT a graph edge kind (the flow graph
  // is WG's own read, `flow/read-flow.ts`); the references index lists `ticket.decided` as no body; the History census 27.517
  // samples it; the MCP write-audit has no `ticket.decided` writer to audit until a Decide tool exists.
  { id: 'KG-01', place: 'graph edge kinds exclude leads_to on purpose', check: () => {
    expect((GRAPH_EDGE_KINDS as readonly string[]).includes('leads_to')).toBe(false);
    mentions('apps/server/src/read/graph-neighbours.ts', "(['blocks', 'relates', 'duplicates'] as const)");
    mentions('apps/server/src/flow/read-flow.ts', "l.kind = 'leads_to'");
    for (const f of ['apps/server/src/read/graph-neighbours.ts', 'apps/server/src/read/graph-path.ts', 'apps/server/src/read/graph-trace.ts']) {
      expect(text(f).includes('leads_to'), `${f} must not carry leads_to`).toBe(false);
    }
  } },
  { id: 'KG-02', place: 'references index and History census know ticket.decided', check: () => {
    mentions('apps/server/src/projections/references.ts', "'ticket.decided':");
    mentions('packages/app-core/test/history-rendered.test.ts', "'ticket.decided'");
  } },
  { id: 'NT3-grep', place: "every source file listing 'stale-ticket'", check: () => {
    // `sweep.ts` PRODUCES stale-ticket only, so it lists no other kind; every other source file lists the whole set.
    const ALLOWED = ['apps/server/src/notifications/sweep.ts'];
    // Plain directory pathspecs: a wildcard pathspec (`apps/*/src`) matches no file under git grep.
    const files = filesWith("'stale-ticket'", 'apps', 'packages', ':!**/migrations/**', ':!**/test/**', ':!**/*.generated.ts');
    expect(files.length, 'the sweep found too few files: the pathspec matches nothing').toBeGreaterThan(5);
    expect(files).toEqual(expect.arrayContaining(['apps/server/src/notifications/sweep.ts', 'packages/app-core/src/inbox/format.ts', 'packages/domain/src/notifications.ts']));
    const lacking = files.filter((f) => !ALLOWED.includes(f))
      .filter((f) => { const t = text(f); return !t.includes('flow-ready') || !t.includes('flow-reopened'); });
    expect(lacking).toEqual([]);
  } },
];
const EXPECTED_IDS = ['8.4-01','8.4-02','8.4-03','8.4-04','8.4-05','8.4-06','8.4-07','8.4-08','8.4-09','8.4-10','8.4-11','8.4-12','8.4-13','8.4-14','8.4-15',
  'NT3-01','NT3-02','NT3-03','NT3-04','NT3-05','NT3-06','NT3-07','NT3-08','KG-01','KG-02','NT3-grep'];

describe('29.145 the Part 2 vocabulary census', () => {
  it('29.145 every §8.4 and NT-3 row holds; a planted row is reported; the table cannot shrink silently', async () => {
    const planted: Row = { id: 'PLANTED', place: 'control', check: () => mentions('apps/server/src/app.ts', 'a_token_that_is_nowhere_in_app_ts') };
    expect((await failures([planted])).map((f) => f.split(' ')[0])).toEqual(['PLANTED']);
    expect(ROWS.map((r) => r.id)).toEqual(EXPECTED_IDS);
    const bad = await failures(ROWS);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
