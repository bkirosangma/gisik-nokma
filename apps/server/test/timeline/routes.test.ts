import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newUlid, TIMELINE_PAGE_SIZE, type LedgerEvent } from '@gisik-nokma/domain';
import { UNAUTHENTICATED_BODY } from '../../src/auth/require-session.js';
import { READ_NOT_FOUND_BODY } from '../../src/read/membership.js';
import { applyCommitted, makeCommitted } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { buildReadTestApp, type ReadWorld } from '../helpers/read-app.js';
import { signInWithPhone } from '../helpers/session.js';
import { seedDraft, seedTimelineWorld, seedWorkspace, type TimelineWorld } from './helpers/world.js';

/**
 * WTG4 T3: the four routes. One database: the read world (its `member`/`neighbour` give the doors their readable and forbidden
 * workspaces) and, beside it, the Timeline world with two of its people signed in (`ama` owns A and is in B; `bo` owns B and is in A).
 */
let db: TestDatabase;
let read: ReadWorld;
let w: TimelineWorld;
let tok: { ama: string; bo: string };
let big: { ws: string; dated: Set<string>; undated: Set<string> };
let draftId: string;

const day = (n: number): string => `2026-10-${String(n).padStart(2, '0')}`;
const getAs = (url: string, token?: string) =>
  read.app.inject({ method: 'GET', url, headers: token === undefined ? {} : { authorization: `Bearer ${token}` } });
const get = (url: string, role?: 'owner' | 'member' | 'outsider') =>
  read.app.inject({ method: 'GET', url, headers: role === undefined ? {} : read.authOf(role) });

beforeAll(async () => {
  db = await createTestDatabase();
  read = await buildReadTestApp(db);
  const ama = await signInWithPhone(read.app, read.otp, '+911111111120');
  const bo = await signInWithPhone(read.app, read.otp, '+911111111121');
  tok = { ama: ama.token, bo: bo.token };
  w = await seedTimelineWorld(db.pool, { ama: ama.userId, bo: bo.userId });
  draftId = await seedDraft(db.pool, { authorId: bo.userId, workspaceId: w.A.workspaceId, projectId: w.A.p1, title: 'Bo private draft', explicitStart: day(9), estimate: 2 });

  // the paging scope: workspace D, 450 dated tickets (project 1) and 450 undated (project 2), so the chunk and the tray each walk 200 + 200 + 50
  const D = await seedWorkspace(db.pool, ama.userId, []);
  const mk = (id: string, project: string, extra: Record<string, unknown>): LedgerEvent =>
    makeCommitted({ workspaceId: D.workspaceId, actorId: ama.userId, entity: { kind: 'ticket', id }, type: 'ticket.created', payload: { typeId: 'task', projectId: project, parentId: null, title: `T ${id}`, ...extra } });
  const dated = Array.from({ length: 450 }, () => newUlid());
  const undated = Array.from({ length: 450 }, () => newUlid());
  await applyCommitted(db.pool, [
    ...dated.map((id) => mk(id, D.p1, { startDate: { date: day(5) }, estimate: 1 })),
    ...undated.map((id) => mk(id, D.p2, {})),
  ]);
  big = { ws: D.workspaceId, dated: new Set(dated), undated: new Set(undated) };
}, 240_000);
afterAll(async () => {
  await read.app.close();
  await db.drop();
});

describe('29.304 the doors', () => {
  it('29.304 401 without a session on EVERY route, 401 on a forged bearer; 200 for a member (control)', async () => {
    const ws = read.world.workspaceId;
    const urls = [`/v1/timeline/index?ws=${ws}`, `/v1/timeline/chunk?ws=${ws}&from=2026-10-01&to=2026-10-07`, `/v1/timeline/tray?ws=${ws}`, `/v1/home/summary?ws=${ws}`];
    for (const url of urls) {
      const none = await get(url);
      expect(none.statusCode, url).toBe(401);
      expect(none.json(), url).toEqual(UNAUTHENTICATED_BODY);
      expect((await getAs(url, 'forged')).statusCode, url).toBe(401);
      expect((await get(url, 'member')).statusCode, url).toBe(200); // control
    }
  });

  it('29.304 bad scope is a named 400 on every route; all-unreadable is the identical 404 for unknown and forbidden', async () => {
    const ws = read.world.workspaceId;
    // the 21 ws ids and the 201 proj ids are DISTINCT: a repeated id would be de-duplicated to one and pass as valid
    const bad = ['', 'ws=', 'ws=not-a-ulid', `ws=${ws}&mine=maybe`, `proj=${Array.from({ length: 201 }, () => newUlid()).join(',')}&ws=${ws}`, `ws=${Array.from({ length: 21 }, () => newUlid()).join(',')}`];
    for (const path of ['/v1/timeline/index?', '/v1/timeline/chunk?from=2026-10-01&to=2026-10-07&', '/v1/timeline/tray?', '/v1/home/summary?']) {
      for (const q of bad) {
        const r = await get(`${path}${q}`, 'member');
        expect(r.statusCode, `${path}${q}`).toBe(400);
        expect(r.json()).toEqual({ error: 'invalid_scope' });
      }
      const unknown = await get(`${path}ws=01HZZZZZZZZZZZZZZZZZZZZZZZ`, 'member');
      const forbidden = await get(`${path}ws=${read.neighbour.workspaceId}`, 'member');
      expect(unknown.statusCode, path).toBe(404);
      expect(forbidden.statusCode, path).toBe(404);
      expect(unknown.json()).toEqual(READ_NOT_FOUND_BODY);
      expect(forbidden.body).toBe(unknown.body);
      expect(forbidden.headers['content-length']).toBe(unknown.headers['content-length']);
    }
  });

  it('29.304 one readable + one unreadable is 200 and nothing of the unreadable appears', async () => {
    const r = await get(`/v1/timeline/index?ws=${[read.world.workspaceId, read.neighbour.workspaceId].sort().join(',')}`, 'member');
    expect(r.statusCode).toBe(200);
    expect(Object.keys(r.json().asOf)).toEqual([read.world.workspaceId]); // control: the readable one IS named (asOf has one key per readable workspace)
    expect(r.body).not.toContain(read.neighbour.workspaceId);
    expect(r.body).not.toContain(read.neighbour.ticketId);
    const s = await get(`/v1/home/summary?ws=${[read.world.workspaceId, read.neighbour.workspaceId].sort().join(',')}`, 'member');
    expect(s.json().workspaceIds).toEqual([read.world.workspaceId]);
    expect(s.body).not.toContain(read.neighbour.workspaceId);
    // 29.307's last clause: the index carries no Home number
    expect(r.json()).not.toHaveProperty('dueSoonDays');
    expect(r.json()).toHaveProperty('tray.count'); // control: the matcher reads the body's members
  });

  it('29.304 a draft of another user is on no route; the author sees their own draft in the index and chunk, never in Home', async () => {
    const ws = w.A.workspaceId;
    const chunkQ = `/v1/timeline/chunk?ws=${ws}&from=${day(1)}&to=${day(28)}`;
    const urls = [`/v1/timeline/index?ws=${ws}`, chunkQ, `/v1/timeline/tray?ws=${ws}`, `/v1/home/summary?ws=${ws}`];
    for (const url of urls) {
      const r = await getAs(url, tok.ama);
      expect(r.statusCode, url).toBe(200);
      expect(r.body, url).not.toContain(draftId);
      expect(r.body, url).not.toContain('Bo private draft');
    }
    // control: the author's own draft IS drawn (the matcher can see it) in the index and in the chunk, and is in no Home list
    const own = await getAs(urls[0]!, tok.bo);
    expect((own.json().items as { id: string }[]).map((i) => i.id)).toContain(draftId);
    expect((await getAs(chunkQ, tok.bo)).body).toContain(draftId);
    expect((await getAs(urls[3]!, tok.bo)).body).not.toContain(draftId);
  });
});

describe('29.305 chunk and tray parameters', () => {
  const ws = (): string => w.A.workspaceId;

  it('29.305 the window: 28 days inclusive is accepted, 29 days, a long span, a reversed or an impossible day are invalid_window; from == to is accepted (control)', async () => {
    const url = (q: string): string => `/v1/timeline/chunk?ws=${ws()}&${q}`;
    for (const ok of ['from=2026-10-01&to=2026-10-28', 'from=2026-10-05&to=2026-10-05']) expect((await getAs(url(ok), tok.ama)).statusCode, ok).toBe(200);
    for (const q of ['from=2026-10-01&to=2026-10-29', 'to=2026-12-01', 'from=2026-10-01', '', 'from=2026-10-05&to=2026-10-01', 'from=2026-02-30&to=2026-03-05', 'from=x&to=y', 'from=2026-10-01&to=2026-12-01']) {
      const r = await getAs(url(q), tok.ama);
      expect(r.statusCode, q).toBe(400);
      expect(r.json(), q).toEqual({ error: 'invalid_window' });
    }
  });

  it('29.305 the cursor must be a ULID on the chunk AND on the tray', async () => {
    for (const url of [`/v1/timeline/chunk?ws=${ws()}&from=2026-10-01&to=2026-10-07&cursor=zzz`, `/v1/timeline/tray?ws=${ws()}&cursor=zzz`]) {
      const r = await getAs(url, tok.ama);
      expect(r.statusCode, url).toBe(400);
      expect(r.json()).toEqual({ error: 'invalid_cursor' });
    }
    expect((await getAs(`/v1/timeline/tray?ws=${ws()}&cursor=${newUlid()}`, tok.ama)).statusCode).toBe(200); // control
  });

  it('29.305 the page limit is an integer in 1..page size on the chunk AND on the tray: 0, negative, fractional, text and over-cap are invalid_limit; a valid limit answers and bounds the page', async () => {
    const c = (l: string): string => `/v1/timeline/chunk?ws=${big.ws}&from=${day(1)}&to=${day(28)}&limit=${l}`;
    const t = (l: string): string => `/v1/timeline/tray?ws=${big.ws}&limit=${l}`;
    for (const mk of [c, t]) {
      for (const bad of ['0', '-1', '1.5', 'abc', '', String(TIMELINE_PAGE_SIZE + 1), '1e2', '%2B5']) {
        const r = await getAs(mk(bad), tok.ama);
        expect(r.statusCode, mk(bad)).toBe(400);
        expect(r.json()).toEqual({ error: 'invalid_limit' });
      }
      const one = await getAs(mk('1'), tok.ama); // control: the smallest valid limit answers with one item and a cursor
      expect(one.statusCode).toBe(200);
      expect(one.json().items).toHaveLength(1);
      expect(one.json().nextCursor).toEqual(one.json().items[0].id);
      const max = await getAs(mk(String(TIMELINE_PAGE_SIZE)), tok.ama); // the cap itself is valid
      expect(max.json().items).toHaveLength(TIMELINE_PAGE_SIZE);
    }
  });

  it('29.305 paging walks every item once (200 + 200 + 50) and ends with null; a tray page after the last is empty', async () => {
    const walk = async (url: string): Promise<{ ids: string[]; sizes: number[]; last: unknown; lastId: string }> => {
      const ids: string[] = [];
      const sizes: number[] = [];
      let cursor: string | null = null;
      let last: unknown = 'unset';
      do {
        const r = await getAs(cursor === null ? url : `${url}&cursor=${cursor}`, tok.ama);
        expect(r.statusCode).toBe(200);
        const b = r.json() as { items: { id: string }[]; nextCursor: string | null };
        ids.push(...b.items.map((i) => i.id));
        sizes.push(b.items.length);
        cursor = b.nextCursor;
        last = b.nextCursor;
      } while (cursor !== null);
      return { ids, sizes, last, lastId: ids[ids.length - 1]! };
    };
    const tray = await walk(`/v1/timeline/tray?ws=${big.ws}`);
    expect(tray.sizes).toEqual([200, 200, 50]);
    expect(tray.last).toBeNull();
    expect(new Set(tray.ids).size).toBe(450);
    expect(new Set(tray.ids)).toEqual(big.undated);
    const chunk = await walk(`/v1/timeline/chunk?ws=${big.ws}&from=${day(1)}&to=${day(28)}`);
    expect(chunk.sizes).toEqual([200, 200, 50]);
    expect(chunk.last).toBeNull();
    expect(new Set(chunk.ids).size).toBe(450);
    expect(new Set(chunk.ids)).toEqual(big.dated);
    const after = await getAs(`/v1/timeline/tray?ws=${big.ws}&cursor=${tray.lastId}`, tok.ama);
    expect(after.json()).toEqual({ items: [], nextCursor: null });
  });
});

describe('29.306 GET /v1/home/summary', () => {
  const summary = async (q: string, token = tok.ama) => {
    const r = await getAs(`/v1/home/summary?${q}`, token);
    expect(r.statusCode, q).toBe(200);
    return r.json() as {
      workspaceIds: string[];
      dueSoonDays: Record<string, number>;
      counts: { tickets: number; open: number; pastDue: number; dueSoon: number; members: number | null; notes: number };
      ids: Record<'tickets' | 'open' | 'pastDue' | 'dueSoon' | 'members' | 'notes', string[]>;
    };
  };
  const fresh: Record<'aTomorrow' | 'bTomorrow' | 'bToday' | 'mine' | 'noteP1' | 'noteP2' | 'noteWs', string> = {
    aTomorrow: newUlid(), bTomorrow: newUlid(), bToday: newUlid(), mine: newUlid(), noteP1: newUlid(), noteP2: newUlid(), noteWs: newUlid(),
  };

  it('29.306 over ONE workspace with no narrowing it equals GET /v1/workspaces/:id/home, field by field', async () => {
    const A = w.A.workspaceId;
    for (const [token, who] of [[tok.ama, 'ama'], [tok.bo, 'bo']] as const) {
      const home = (await getAs(`/v1/workspaces/${A}/home`, token)).json() as Record<string, unknown> & { counts: Record<string, unknown>; ids: Record<string, unknown> };
      const sum = await summary(`ws=${A}`, token);
      expect(sum.counts, who).toEqual(home['counts']);
      expect(sum.ids, who).toEqual(home['ids']);
      expect(sum.dueSoonDays[A], who).toBe(home['dueSoonDays']);
    }
  });

  it('29.306 over two workspaces: each ticket is classified by its OWN dueSoonDays, Members count once, Me narrows tickets only, projects narrow tickets and notes', async () => {
    const { A, B } = w;
    const ama = { A: { workspaceId: A.workspaceId, actorId: w.ama }, B: { workspaceId: B.workspaceId, actorId: w.bo } };
    const task = (ws: { workspaceId: string; actorId: string }, id: string, project: string, extra: Record<string, unknown>): LedgerEvent =>
      makeCommitted({ ...ws, entity: { kind: 'ticket', id }, type: 'ticket.created', payload: { typeId: 'task', projectId: project, parentId: null, title: `S ${id}`, ...extra } });
    const note = (id: string, home: string): LedgerEvent =>
      makeCommitted({ ...ama.A, entity: { kind: 'note', id }, type: 'note.created', payload: { title: `N ${id}`, homeProjectId: home, scope: { mode: 'workspace' } } });
    await applyCommitted(db.pool, [
      makeCommitted({ workspaceId: B.workspaceId, actorId: w.bo, entity: { kind: 'workspace', id: B.workspaceId }, type: 'workspace.settings_set', payload: { staleDays: 14, dueSoonDays: 0 } }),
      // the frozen clock is 2026-08-20 12:00Z (IST 17:30 on 08-20): tomorrow is 08-21
      task(ama.A, fresh.aTomorrow, A.p1, { dueDate: { date: '2026-08-21' } }),
      task(ama.B, fresh.bTomorrow, B.p1, { dueDate: { date: '2026-08-21' } }),
      task(ama.B, fresh.bToday, B.p1, { dueDate: { date: '2026-08-20' } }),
      task(ama.A, fresh.mine, A.p2, {}),
      makeCommitted({ ...ama.A, entity: { kind: 'ticket', id: fresh.mine }, type: 'ticket.assigned', payload: { assigneeId: w.ama } }),
      note(fresh.noteP1, A.p1),
      note(fresh.noteP2, A.p2),
      note(fresh.noteWs, ''),
    ]);
    const both = `ws=${[A.workspaceId, B.workspaceId].sort().join(',')}`;
    const all = await summary(both);
    expect(all.dueSoonDays).toEqual({ [A.workspaceId]: 7, [B.workspaceId]: 0 }); // exact: two keys alone would pass a copied number
    expect(all.ids.dueSoon).toContain(fresh.aTomorrow); // A's window is 7 days
    expect(all.ids.dueSoon).toContain(fresh.bToday); // control: B's window is not empty (today)
    expect(all.ids.dueSoon).not.toContain(fresh.bTomorrow); // B's window is today only
    // Members: ama and bo belong to BOTH, and are counted once
    const aOnly = await summary(`ws=${A.workspaceId}`);
    expect(aOnly.counts.members).toBe(2);
    expect(all.counts.members).toBe(2);
    expect(new Set(all.ids.members).size).toBe(all.ids.members.length);
    // Me narrows tickets (a strict decrease), not Members or Notes
    const me = await summary(`${both}&mine=1`);
    expect(me.counts.tickets).toBeLessThan(all.counts.tickets);
    expect(me.ids.tickets).toContain(fresh.mine);
    expect(me.counts.members).toBe(all.counts.members);
    expect(me.counts.notes).toBe(all.counts.notes);
    // a project narrows tickets AND notes; a workspace-scope note stays
    const p1 = await summary(`${both}&proj=${A.p1}`);
    expect(p1.counts.tickets).toBeLessThan(all.counts.tickets);
    expect(p1.ids.tickets).not.toContain(fresh.mine); // homed in p2
    expect(p1.counts.notes).toBeLessThan(all.counts.notes);
    expect(p1.ids.notes).toContain(fresh.noteP1);
    expect(p1.ids.notes).toContain(fresh.noteWs);
    expect(p1.ids.notes).not.toContain(fresh.noteP2);
    expect(all.ids.notes).toContain(fresh.noteP2); // control: it is there without the narrowing
  });
});
