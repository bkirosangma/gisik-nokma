import { describe, expect, it } from 'vitest';
import { flowTools } from '../src/tools/flow-tools.js';
import { addDays, chunkStarts, compareKeys, mondayOnOrBefore } from '../src/tools/timeline-window.js';
import { WS, fakeFlow, ulid } from './fixtures/flow-fixtures.js';

const P = '/v1/timeline';
const [A, B, C, D, E, F, G, H, I, J, X, Y, Z, HIDDEN] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'X', 'Y', 'Z', 'HID'].map((n) => ulid(`TL${n}`)) as [string, string, string, string, string, string, string, string, string, string, string, string, string, string];
const seg = (start: string, end: string, type = 'planned', pass: number | null = 1) => ({ start, end, pass, type });
const entry = (id: string, key: string | null, over: Record<string, unknown> = {}) => ({
  id, key, draft: key === null, kind: 'ticket', lane: 'p1', segments: [seg('2026-10-05', '2026-10-09')], pin: { notes: 0, attachments: 0 },
  resolution: null, category: 'open', flowId: null, ...over,
});
const index = (items: unknown[], over: Record<string, unknown> = {}) => ({ today: '2026-10-07', asOf: {}, truncated: null, items, flows: [], tray: { count: 0 }, ...over });
const detail = (id: string, title: string) => ({ id, title, stateId: 'todo', stateName: 'To do', basis: 'explicit' });
type Out = { today: string; from: string; to: string; items: Array<Record<string, unknown> & { id: string }>; flows: Array<{ id: string; nodes: string[]; edges: unknown[] }>; trayCount: number; tray?: unknown[]; truncated: boolean; nextCursor: string | null };
const run = (f: ReturnType<typeof fakeFlow>, args: Record<string, unknown> = { workspaceId: WS }) =>
  flowTools(f.session).find((t) => t.name === 'get_timeline')!.handler(args) as Promise<Out>;
const q = (path: string) => new URL(path, 'http://x').searchParams;

describe('29.382 the date helpers', () => {
  it('29.382 mondayOnOrBefore, addDays, chunkStarts and natural key order', () => {
    expect(mondayOnOrBefore('2026-09-23')).toBe('2026-09-21'); // a Wednesday
    expect(mondayOnOrBefore('2026-09-21')).toBe('2026-09-21'); // a Monday stays
    expect(mondayOnOrBefore('2026-09-27')).toBe('2026-09-21'); // a Sunday goes back six days
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(chunkStarts('2026-09-23', '2026-12-06')).toEqual(['2026-09-21', '2026-10-19', '2026-11-16']);
    expect(chunkStarts('2026-10-19', '2026-11-15')).toEqual(['2026-10-19']); // the window ends on the chunk's last day: no extra chunk
    expect(['GN-10', 'GN-9', null, 'AA-2'].sort(compareKeys)).toEqual(['AA-2', 'GN-9', 'GN-10', null]);
  });
});

describe('29.382 get_timeline window, order, paging', () => {
  it('29.382 reads today-14..today+60 from the index, one chunk per Monday-aligned 28 days, every page, and sends the scope', async () => {
    const f = fakeFlow({
      [`${P}/index`]: index([entry(A, 'GN-1'), entry(B, 'GN-2')]),
      [`${P}/chunk`]: (path: string) => (q(path).get('cursor') === 'c1' ? { items: [detail(B, 'Beta')], nextCursor: null } : { items: [detail(A, 'Alpha')], nextCursor: 'c1' }),
    });
    const out = await run(f);
    expect([out.today, out.from, out.to]).toEqual(['2026-10-07', '2026-09-23', '2026-12-06']);
    expect(q(f.gets[0]!).get('ws')).toBe(WS);
    expect(q(f.gets[0]!).get('mine')).toBe('0');
    expect(q(f.gets[0]!).has('proj')).toBe(false);
    const chunks = f.gets.filter((p) => p.startsWith(`${P}/chunk`));
    expect(chunks.filter((p) => !q(p).has('cursor')).map((p) => [q(p).get('from'), q(p).get('to')])).toEqual([
      ['2026-09-21', '2026-10-18'], ['2026-10-19', '2026-11-15'], ['2026-11-16', '2026-12-13'],
    ]);
    expect(chunks).toHaveLength(6); // two pages per chunk: the second page is read too
    expect(out.items.map((i) => [i.id, i['title']])).toEqual([[A, 'Alpha'], [B, 'Beta']]);
    expect(out.items[0]).toMatchObject({ basis: 'explicit', state: { id: 'todo' } });
    // the scope arguments reach the query
    const g = fakeFlow({ [`${P}/index`]: index([]), [`${P}/chunk`]: { items: [], nextCursor: null } });
    await run(g, { workspaceIds: [WS, ulid('WS2')], projectIds: [ulid('PRJ')], mine: true });
    expect(q(g.gets[0]!).get('ws')).toBe([WS, ulid('WS2')].sort().join(','));
    expect(q(g.gets[0]!).get('proj')).toBe(ulid('PRJ'));
    expect(q(g.gets[0]!).get('mine')).toBe('1');
  });

  it('29.382 keeps what overlaps the window (both edges inclusive) and sorts by first start, natural key, id; a draft goes last at a tie', async () => {
    const items = [
      entry(A, 'GN-10'), entry(B, 'GN-9'), entry(C, null),
      entry(D, 'GN-4', { segments: [seg('2026-10-01', '2026-10-02')] }),
      entry(E, 'GN-5', { segments: [seg('2027-03-01', '2027-03-02')] }), // after the window
      entry(F, 'GN-3', { segments: [seg('2026-08-01', '2026-08-03', 'actual'), seg('2026-10-06', '2026-10-08')] }), // one segment inside: kept, first start is August
      entry(G, 'GN-7', { segments: [seg('2026-09-01', '2026-09-10')] }), // before the window
      entry(H, 'GN-6', { segments: [seg('2026-09-20', '2026-09-23')] }), // ends ON from: kept
      entry(I, 'GN-8', { segments: [seg('2026-12-06', '2026-12-08')] }), // starts ON to: kept
      entry(J, 'GN-11', { segments: [seg('2026-12-07', '2026-12-09')] }), // one day after to
    ];
    const out = await run(fakeFlow({ [`${P}/index`]: index(items), [`${P}/chunk`]: { items: [], nextCursor: null } }));
    expect(out.items.map((i) => i.id)).toEqual([F, H, D, B, A, C, I]);
    expect(out.items.find((i) => i.id === C)).toMatchObject({ key: null, draft: true, title: null }); // a missing detail is null, not a guess
    expect(out.items.find((i) => i.id === F)?.['segments']).toHaveLength(2); // segments are not clipped
  });

  it('29.382 limit and cursor page the sorted list; a foreign cursor is refused', async () => {
    const items = ['1', '2', '3', '4', '5'].map((n) => entry(ulid(`TP${n}`), `GN-${n}`, { segments: [seg(`2026-10-0${n}`, `2026-10-0${n}`)] }));
    const f = () => fakeFlow({ [`${P}/index`]: index(items), [`${P}/chunk`]: { items: [], nextCursor: null } });
    const p1 = await run(f(), { workspaceId: WS, limit: 2 });
    expect(p1.items.map((i) => i['key'])).toEqual(['GN-1', 'GN-2']);
    expect(p1.nextCursor).toBe('2');
    const p3 = await run(f(), { workspaceId: WS, limit: 2, cursor: '4' });
    expect(p3.items.map((i) => i['key'])).toEqual(['GN-5']);
    expect(p3.nextCursor).toBeNull();
    await expect(run(f(), { workspaceId: WS, cursor: '99' })).rejects.toThrow('cursor is not one this tool gave out');
    await expect(run(f(), { workspaceId: WS, limit: 501 })).rejects.toThrow(/500/); // the schema caps at 500 (zod names the bound)
    await expect(run(f(), { workspaceId: WS, limit: 500 })).resolves.toMatchObject({ nextCursor: null }); // control: all five on one page
  });

  it('29.382 refuses a bad scope or window before anything is sent; exactly 180 days is read', async () => {
    const none = fakeFlow({});
    await expect(run(none, {})).rejects.toThrow('get_timeline needs a scope: pass workspaceId (one workspace) or workspaceIds (several).');
    await expect(run(none, { workspaceId: WS, workspaceIds: [WS] })).rejects.toThrow('get_timeline takes workspaceId OR workspaceIds, not both.');
    await expect(run(none, { workspaceId: WS, from: '2026-10-09', to: '2026-10-05' })).rejects.toThrow('to must not be before from.');
    await expect(run(none, { workspaceId: WS, from: '2026-04-01', to: '2026-09-28' })).rejects.toThrow('the window is 181 days; get_timeline reads at most 180 days at a time');
    await expect(run(none, { workspaceId: WS, from: '2026-02-30', to: '2026-03-05' })).rejects.toThrow(/a real day as YYYY-MM-DD/); // not a real day: the refine's own message
    expect(none.gets).toEqual([]); // nothing was sent
    const ok = fakeFlow({ [`${P}/index`]: index([]), [`${P}/chunk`]: { items: [], nextCursor: null } });
    const out = await run(ok, { workspaceId: WS, from: '2026-04-01', to: '2026-09-27' }); // 180 days inclusive
    expect([out.from, out.to]).toEqual(['2026-04-01', '2026-09-27']);
    // only `from` given: the default `to` may push the window past 180 days; that is refused after the index answers
    await expect(run(fakeFlow({ [`${P}/index`]: index([]) }), { workspaceId: WS, from: '2026-01-01' })).rejects.toThrow('the window is');
  });
});

describe('29.329 get_timeline keeps the "+N earlier" summary', () => {
  it('29.329 a pass-0 summary segment keeps `earlier`; control: an ordinary segment carries none', async () => {
    const sum = { ...seg('2026-09-01', '2026-09-04', 'actual', 0), earlier: 2 };
    const out = await run(fakeFlow({ [`${P}/index`]: index([entry(X, 'GN-1', { segments: [sum, seg('2026-10-05', '2026-10-09', 'actual', 3)] })]), [`${P}/chunk`]: { items: [], nextCursor: null } }), { workspaceId: WS, from: '2026-08-01', to: '2026-10-30' });
    const segs = out.items.find((i) => i.id === X)?.['segments'] as Array<Record<string, unknown>>;
    expect(segs[0]).toMatchObject({ pass: 0, earlier: 2 });
    expect('earlier' in (segs[1] as object)).toBe(false);
  });
});

describe('29.383 get_timeline pin, ids, tray, visibility', () => {
  it('29.383 pin counts ride each entry; an id outside the answer is null; flows keep only edges between returned entries', async () => {
    const items = [
      entry(X, 'GN-1', { pin: { notes: 2, attachments: 1 }, flowId: 'f1' }),
      entry(Y, 'GN-2', { flowId: 'f1', resolution: { kind: 'not-taken', decisionTicketId: HIDDEN, outcome: 'No', pass: 1 } }),
      entry(Z, 'GN-3', { flowId: 'f1', resolution: { kind: 'not-taken', decisionTicketId: X, outcome: 'No', pass: 1 } }),
    ];
    const flows = [{ id: 'f1', nodes: [{ id: X }, { id: Y }, { id: Z }], edges: [{ kind: 'leads_to', from: X, to: Z }, { kind: 'leads_to', from: HIDDEN, to: Y }] }];
    const out = await run(fakeFlow({ [`${P}/index`]: index(items, { flows }), [`${P}/chunk`]: { items: [], nextCursor: null } }));
    expect(JSON.stringify(out)).not.toContain(HIDDEN);
    expect(out.items.find((i) => i.id === X)?.['pin']).toEqual({ notes: 2, attachments: 1 });
    expect(out.items.find((i) => i.id === Y)?.['resolution']).toEqual({ kind: 'not-taken', decisionTicketId: null, outcome: 'No', pass: 1 });
    expect(out.items.find((i) => i.id === Z)?.['resolution']).toMatchObject({ decisionTicketId: X }); // control: a visible Decision keeps its id
    expect(out.flows).toEqual([{ id: 'f1', nodes: [X, Y, Z], edges: [{ kind: 'leads_to', from: X, to: Z }] }]);
  });

  it('29.383 includeTray reads one tray page; without it the tray route is not called; trayCount is always the index count', async () => {
    const routes = {
      [`${P}/index`]: index([entry(X, 'GN-1')], { tray: { count: 3 } }),
      [`${P}/chunk`]: { items: [], nextCursor: null },
      [`${P}/tray`]: { items: [{ id: Y, key: 'GN-2', title: 'No dates', reason: 'no-dates' }], nextCursor: 'more' },
    };
    const without = fakeFlow(routes);
    const a = await run(without);
    expect(a.trayCount).toBe(3);
    expect(a).not.toHaveProperty('tray');
    expect(without.gets.some((p) => p.startsWith(`${P}/tray`))).toBe(false);
    const withTray = fakeFlow(routes);
    const b = await run(withTray, { workspaceId: WS, includeTray: true });
    expect(b.tray).toEqual([{ id: Y, key: 'GN-2', title: 'No dates', reason: 'no-dates' }]);
    expect(withTray.gets.filter((p) => p.startsWith(`${P}/tray`))).toHaveLength(1); // one page only, however many there are
    expect(b.trayCount).toBe(3);
  });

  it('29.383 a workspace the caller cannot read, and an answer of the wrong shape, are said plainly', async () => {
    await expect(run(fakeFlow({}))).rejects.toThrow('workspace not found or not visible to you');
    const bad = index([entry(X, 'GN-1')]);
    delete (bad.items[0] as Record<string, unknown>)['pin'];
    await expect(run(fakeFlow({ [`${P}/index`]: bad }))).rejects.toThrow(/items\.0\.pin.*server/);
    await expect(run(fakeFlow({ [`${P}/index`]: index([entry(X, 'GN-1')]), [`${P}/chunk`]: { items: [], nextCursor: null } }))).resolves.toMatchObject({ items: [{ id: X, pin: { notes: 0, attachments: 0 } }] }); // control: the same entry with its pin
  });
});