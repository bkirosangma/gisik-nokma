import { describe, expect, it } from 'vitest';
import { HttpError } from '../src/http-client.js';
import { flowTools } from '../src/tools/flow-tools.js';
import { publishOrder } from '../src/tools/publish-order.js';
import { WS, fakeFlow, flowNode, flowWire, ulid } from './fixtures/flow-fixtures.js';

const N = ulid('PUB'); // a published ticket in the flow
const P = ulid('PAR'); // a draft parent
const C = ulid('CHD'); // its draft child, listed FIRST in flow order
const L = ulid('LST'); // another draft
const FLOW = `/v1/workspaces/${WS}/tickets/${N}/flow`;
const PUB = `/v1/workspaces/${WS}/drafts/publish`;
const draft = (id: string, title: string, over: Record<string, unknown> = {}) => flowNode(id, { draft: true, key: null, title, ...over });
const wire = () => flowWire([flowNode(N, { title: 'Published' }), draft(C, 'Child', { parentId: P }), draft(P, 'Parent'), draft(L, 'Last')]);
const keys = (ids: string[]) => ({ results: ids.map((ticketId, i) => ({ ticketId, key: `GN-${20 + i}` })) });
const run = (f: ReturnType<typeof fakeFlow>, args: Record<string, unknown> = {}) =>
  flowTools(f.session).find((t) => t.name === 'publish_flow')!.handler({ workspaceId: WS, ticketId: N, ...args }) as Promise<Record<string, any>>;
const posted = (f: ReturnType<typeof fakeFlow>) => f.posts.map((p) => p.body as { ticketIds: string[]; origin: string });

describe('29.387 publish_flow', () => {
  it('29.387 publishOrder puts a draft parent ahead of its children and keeps flow order otherwise', () => {
    const d = (id: string, parentId: string | null = null) => ({ id, title: id, parentId });
    expect(publishOrder([d('c', 'p'), d('p'), d('l')]).map((x) => x.id)).toEqual(['p', 'c', 'l']);
    expect(publishOrder([d('a'), d('b'), d('c')]).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(publishOrder([d('c', 'outside'), d('b')]).map((x) => x.id)).toEqual(['c', 'b']); // a parent outside the flow is the server's to refuse
    expect(publishOrder([d('a', 'b'), d('b', 'a')]).map((x) => x.id).sort()).toEqual(['a', 'b']); // a cycle cannot loop (the hierarchy forbids one; the guard is cheap)
  });

  it('29.387 without confirm: true it is a preview in publish order and sends no write; with it, one request in that order', async () => {
    const f = fakeFlow({ [FLOW]: wire() }, { posts: { [PUB]: keys([P, C, L]) } });
    const preview = await run(f);
    expect(preview).toMatchObject({ preview: true, nothingChanged: true, counts: { drafts: 3 }, confirm: 'pass confirm: true to publish' });
    expect(preview['drafts']).toEqual([
      { position: 1, id: P, title: 'Parent', parentTitle: null },
      { position: 2, id: C, title: 'Child', parentTitle: 'Parent' },
      { position: 3, id: L, title: 'Last', parentTitle: null },
    ]);
    expect(preview['wouldChange']).toContain('never reused');
    expect(preview['wouldChange']).toContain('1. "Parent", 2. "Child", 3. "Last"');
    expect(f.posts).toEqual([]); // the recorded requests: the preview wrote nothing
    expect((await run(f, { confirm: false }))['preview']).toBe(true); // control: false is not consent
    const done = await run(f, { confirm: true });
    expect(posted(f)).toEqual([{ ticketIds: [P, C, L], origin: 'mcp' }]); // parent ahead of its child although the flow listed the child first; origin rides the body (Drafts T5b)
    expect(done).toEqual({ published: [{ ticketId: P, key: 'GN-20', title: 'Parent' }, { ticketId: C, key: 'GN-21', title: 'Child' }, { ticketId: L, key: 'GN-22', title: 'Last' }], count: 3 });
  });

  it('29.387 a retry after a lost response re-reads the flow: ids that are no longer drafts drop out', async () => {
    let reads = 0;
    const f = fakeFlow(
      { [FLOW]: () => (reads++ === 0 ? wire() : flowWire([flowNode(N), flowNode(P, { title: 'Parent' }), draft(C, 'Child', { parentId: P }), draft(L, 'Last')])) },
      { posts: { [PUB]: (body: unknown) => { if (reads === 1) throw new Error('socket hang up'); return keys((body as { ticketIds: string[] }).ticketIds); } } },
    );
    await expect(run(f, { confirm: true })).rejects.toThrow('socket hang up'); // the answer was lost
    const again = await run(f, { confirm: true });
    expect(posted(f)).toEqual([{ ticketIds: [P, C, L], origin: 'mcp' }, { ticketIds: [C, L], origin: 'mcp' }]); // the parent is already published
    expect(again['count']).toBe(2);
  });

  it('29.387 a flow with no drafts says so and sends nothing; control: one draft publishes', async () => {
    const none = fakeFlow({ [FLOW]: flowWire([flowNode(N)]) }, { posts: { [PUB]: keys([]) } });
    expect(await run(none, { confirm: true })).toMatchObject({ published: [], nothingToPublish: true });
    expect(none.posts).toEqual([]);
    const one = fakeFlow({ [FLOW]: flowWire([flowNode(N), draft(L, 'Last')]) }, { posts: { [PUB]: keys([L]) } });
    expect((await run(one, { confirm: true }))['count']).toBe(1);
  });

  it('29.387 more than 200 drafts are refused up front, preview or not, with nothing sent; control: exactly 200 publish in ONE request', async () => {
    const many = (n: number) => flowWire([flowNode(N), ...Array.from({ length: n }, (_, i) => draft(ulid(`M${String(i).padStart(3, "0")}`), `Draft ${i + 1}`))]);
    const big = fakeFlow({ [FLOW]: many(241) }, { posts: { [PUB]: keys([]) } });
    const sentence = 'This flow has 241 drafts; publish_flow publishes at most 200 at once (it never splits a publish). Publish it in parts from the app.';
    await expect(run(big, { confirm: true })).rejects.toThrow(sentence);
    await expect(run(big, {})).rejects.toThrow(sentence); // the preview too: it would promise a publish the route refuses
    expect(big.posts).toEqual([]); // never batched, never sent
    expect(big.gets.every((g) => g.startsWith(FLOW))).toBe(true); // the flow read and nothing else
    const two00 = many(200);
    const edge = fakeFlow({ [FLOW]: two00 }, { posts: { [PUB]: keys(two00.nodes.filter((n) => n.draft).map((n) => n.id)) } });
    expect((await run(edge, { confirm: true }))['count']).toBe(200); // control: at the limit
    expect(posted(edge)).toHaveLength(1);
    expect(posted(edge)[0]!.ticketIds).toHaveLength(200);
  });

  it('29.387 a 409 refusal is the product\'s words naming the draft and saying nothing was published; a 404 and a wrong reply are said plainly', async () => {
    const refuse = (reason: string) => () => { throw new HttpError(409, { rule: 'draft.publish-refused', ticketId: C, cause: { rule: 'draft.parent-unpublished', reason } }); };
    const f = fakeFlow({ [FLOW]: wire() }, { posts: { [PUB]: refuse('Publish the parent first.') } });
    await expect(run(f, { confirm: true })).rejects.toThrow('refused by draft.parent-unpublished: Publish the parent first (draft "Child", nothing was published).');
    const unknown = fakeFlow({ [FLOW]: wire() }, { posts: { [PUB]: () => { throw new HttpError(404, { error: 'not_found' }); } } });
    await expect(run(unknown, { confirm: true })).rejects.toThrow('ticket not found or not visible to you (nothing was published).');
    const odd = fakeFlow({ [FLOW]: wire() }, { posts: { [PUB]: () => { throw new HttpError(409, { surprise: true }); } } });
    await expect(run(odd, { confirm: true })).rejects.toThrow('gisik-nokma answered 409: {"surprise":true}'); // the body rides the message (a bare HttpError says only "answered 409")
    const wrong = fakeFlow({ [FLOW]: wire() }, { posts: { [PUB]: keys([L]) } }); // the server published a different set
    await expect(run(wrong, { confirm: true })).rejects.toThrow('a different set of drafts');
    await expect(run(fakeFlow({}), { confirm: true })).rejects.toThrow('ticket not found or not visible to you'); // the flow is not readable
  });
});
