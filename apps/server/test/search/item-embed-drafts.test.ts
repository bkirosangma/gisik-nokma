import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newUlid, type LedgerEvent } from '@gisik-nokma/domain';
import { nudgesItemEmbedding } from '../../src/search/nudge.js';
import { startEmbedWorker } from '../../src/search/embed-worker.js';
import { applyCommitted, makeCommitted } from '../helpers/apply.js';
import { createTestDatabase, type TestDatabase } from '../helpers/db.js';
import { seedNotesFixture, type NotesFixture } from '../helpers/notes-fixture.js';

/**
 * Drafts leave no trace until publish: the embedding worker's items pass (`embed-worker.ts`) never
 * writes `search_item_chunks` rows for a draft ticket or a comment on one (28.200).
 * Separate from `item-embed.test.ts`, whose ordered world counts exact pass sizes.
 */
let db: TestDatabase;
let fixture: NotesFixture;
let embedCalls: string[][] = [];
let logged: string[] = [];
const MODEL = 'test-model@1';
const PUBLISHED_TITLE = 'Quokka published errand';
const DRAFT_TITLE = 'Wombat secret draft';
const DRAFT_COMMENT = 'Wombat whispered comment';

function fakeVector(text: string): Float32Array {
  const vector = new Float32Array(512);
  let seed = 7;
  for (const char of text) seed = (seed * 31 + char.codePointAt(0)!) % 100_003;
  for (let index = 0; index < vector.length; index += 1) {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_647;
    vector[index] = (seed / 2_147_483_647) * 2 - 1;
  }
  let sum = 0;
  for (const value of vector) sum += value * value;
  const norm = Math.sqrt(sum);
  for (let index = 0; index < vector.length; index += 1) vector[index] = (vector[index] ?? 0) / norm;
  return vector;
}

async function pass(): Promise<number> {
  const w = startEmbedWorker(db.pool, {
    intervalMs: 3_600_000,
    model: MODEL,
    log: (msg) => logged.push(msg),
    embedTexts: async (texts) => {
      embedCalls.push([...texts]);
      return texts.map(fakeVector);
    },
  });
  try {
    return await w.runOnce();
  } finally {
    w.stop();
  }
}

const ev = (id: string, type: string, payload: unknown, actorId = fixture.ids.owner): LedgerEvent =>
  makeCommitted({ workspaceId: fixture.WS, actorId, entity: { kind: 'ticket', id }, type, payload });
const textDoc = (text: string) => ({ type: 'doc', attrs: { schemaVersion: 2 }, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const chunkCount = async (ticketId: string): Promise<number> =>
  Number((await db.pool.query<{ n: string }>('SELECT count(*)::text AS n FROM search_item_chunks WHERE ticket_id = $1', [ticketId])).rows[0]!.n);
const embeddedTexts = (): string[] => embedCalls.flat();

beforeAll(async () => {
  db = await createTestDatabase();
  fixture = await seedNotesFixture(db.pool);
}, 60_000);
afterAll(async () => {
  await db.drop();
});

describe('28.200 the embedding worker skips drafts (their text is not indexed until publish)', () => {
  it('a published ticket is embedded; a draft and its comment get no chunk rows; residue is removed; publish embeds it; ticket.published nudges', async () => {
    logged = [];
    embedCalls = [];
    const published = newUlid();
    const draft = newUlid();
    const comment = ev(draft, 'comment.added', { body: textDoc(DRAFT_COMMENT) }, fixture.ids.author);
    await applyCommitted(db.pool, [
      ev(published, 'ticket.created', { typeId: 'task', projectId: fixture.P, parentId: null, title: PUBLISHED_TITLE }),
      ev(draft, 'ticket.created', { typeId: 'task', projectId: fixture.P, parentId: null, title: DRAFT_TITLE, start: 'backlog', draft: true }, fixture.ids.author),
      comment,
    ]);
    const { rows: flagged } = await db.pool.query<{ draft_author_id: string | null }>('SELECT draft_author_id FROM proj_tickets WHERE ticket_id = $1', [draft]);
    expect(flagged[0]?.draft_author_id, 'the seeded ticket really is a draft').not.toBeNull();

    // Control first: the published ticket is embedded by the same pass.
    expect(await pass()).toBeGreaterThan(0);
    expect(await chunkCount(published)).toBeGreaterThan(0);
    expect(embeddedTexts()).toContain(PUBLISHED_TITLE);

    // The draft and its comment: no rows, and the embedder never saw their text.
    expect(await chunkCount(draft)).toBe(0);
    expect(embeddedTexts().filter((text) => text.includes('Wombat'))).toEqual([]);

    // Planted residue (a pre-fix row): the cleanup removes it, and it is not re-embedded.
    await db.pool.query(
      `INSERT INTO search_item_chunks (item_kind, item_id, chunk_index, workspace_id, ticket_id, heading_path, chunk_text, model, source_hash, embedding)
       VALUES ('ticket', $1, 0, $2, $1, '', $3, $4, 'stale', $5)`,
      [draft, fixture.WS, DRAFT_TITLE, MODEL, `[${Array.from(fakeVector(DRAFT_TITLE)).join(',')}]`],
    );
    expect(await chunkCount(draft), 'control: the residue is planted').toBe(1);
    expect(await pass()).toBeGreaterThan(0);
    expect(await chunkCount(draft)).toBe(0);
    expect(embeddedTexts().filter((text) => text.includes('Wombat'))).toEqual([]);

    // Publish: the next pass embeds the ticket and its comment.
    const publish = ev(draft, 'ticket.published', { projectId: fixture.P }, fixture.ids.author);
    await applyCommitted(db.pool, [publish]);
    expect(nudgesItemEmbedding(publish), 'ticket.published wakes the worker').toBe(true);
    expect(await pass()).toBeGreaterThan(0);
    expect(embeddedTexts()).toContain(DRAFT_TITLE);
    expect(embeddedTexts()).toContain(DRAFT_COMMENT);
    expect(await chunkCount(draft)).toBeGreaterThan(1);
    expect(logged).toEqual([]);
  });
});
