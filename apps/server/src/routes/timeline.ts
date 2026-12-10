import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { IST_DAY_REGEX, TIMELINE_PAGE_SIZE, ULID_REGEX } from '@gisik-nokma/domain';
import type { Queryable } from '../db/queryable.js';
import { READ_NOT_FOUND_BODY } from '../read/membership.js';
import { dayNumber } from '../timeline/days.js';
import { readTimelineChunk } from '../timeline/read-chunk.js';
import { readTimelineIndex } from '../timeline/read-index.js';
import { readHomeSummary } from '../timeline/read-summary.js';
import { readTimelineTray } from '../timeline/read-tray.js';
import { parseTimelineScope, readableWorkspaces, type TimelineScope } from '../timeline/scope.js';

const DAY = IST_DAY_REGEX; // the one day shape (11.183)
/** A real calendar day: `2026-02-30` matches the shape and V8 rolls it to 03-02, so the round trip is what rejects it. */
const realDay = (s: unknown): s is string => typeof s === 'string' && DAY.test(s) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
/** The longest chunk window, in days after `from` (28 days inclusive). */
const MAX_WINDOW_SPAN = 27;
const DIGITS = /^\d+$/;

type Q = Record<string, unknown>;
type Readable = Awaited<ReturnType<typeof readableWorkspaces>>;

/** `undefined` when absent, a ULID when valid, `null` when malformed (a 400). */
function cursorOf(raw: unknown): string | undefined | null {
  if (raw === undefined) return undefined;
  return typeof raw === 'string' && ULID_REGEX.test(raw) ? raw : null;
}

/**
 * The client's page size: absent is the fixed `TIMELINE_PAGE_SIZE`; present it must be an integer in `1..TIMELINE_PAGE_SIZE`.
 * `null` is a 400. The reads cast on `limit >= 1` (a 0 would make a page that never advances), so this is their door.
 */
function limitOf(raw: unknown): number | null {
  if (raw === undefined) return TIMELINE_PAGE_SIZE;
  if (typeof raw !== 'string' || !DIGITS.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= TIMELINE_PAGE_SIZE ? n : null;
}

/**
 * Shared gate: scope (400) → readable workspaces (404 when none, the frozen not-found body: an unknown workspace and a
 * forbidden one are the same bytes) → handler. D-W4-3.
 */
async function gated(
  d: { pool: Queryable },
  request: { query: unknown; currentUserId: string },
  reply: { status(n: number): { send(b: unknown): unknown } },
  run: (readable: Readable, scope: TimelineScope) => Promise<unknown>,
): Promise<unknown> {
  const scope = parseTimelineScope(request.query as Q);
  if (scope === null) return reply.status(400).send({ error: 'invalid_scope' });
  const readable = await readableWorkspaces(d.pool, request.currentUserId, scope);
  if (readable.length === 0) return reply.status(404).send(READ_NOT_FOUND_BODY);
  return run(readable, scope);
}

/** The Timeline graph's three reads and Home's scope summary (WTG Part 4 T3). */
export function registerTimelineRoutes(
  app: FastifyInstance,
  deps: { pool: Queryable; now?: () => Date },
  requireSession: preHandlerHookHandler,
): void {
  const d = { pool: deps.pool, now: deps.now ?? ((): Date => new Date()) };

  app.get('/v1/timeline/index', { preHandler: requireSession }, (request, reply) =>
    gated(d, request, reply, (readable, scope) => readTimelineIndex(d.pool, readable, request.currentUserId, scope, d.now())),
  );

  app.get('/v1/timeline/chunk', { preHandler: requireSession }, (request, reply) => {
    const { from, to } = request.query as Q;
    if (!realDay(from) || !realDay(to) || from > to || dayNumber(to) - dayNumber(from) > MAX_WINDOW_SPAN) {
      return reply.status(400).send({ error: 'invalid_window' });
    }
    const cursor = cursorOf((request.query as Q)['cursor']);
    if (cursor === null) return reply.status(400).send({ error: 'invalid_cursor' });
    const limit = limitOf((request.query as Q)['limit']);
    if (limit === null) return reply.status(400).send({ error: 'invalid_limit' });
    return gated(d, request, reply, (readable, scope) =>
      readTimelineChunk(d.pool, readable, request.currentUserId, scope, d.now(), { from, to }, cursor, limit),
    );
  });

  app.get('/v1/timeline/tray', { preHandler: requireSession }, (request, reply) => {
    const cursor = cursorOf((request.query as Q)['cursor']);
    if (cursor === null) return reply.status(400).send({ error: 'invalid_cursor' });
    const limit = limitOf((request.query as Q)['limit']);
    if (limit === null) return reply.status(400).send({ error: 'invalid_limit' });
    return gated(d, request, reply, (readable, scope) =>
      readTimelineTray(d.pool, readable, request.currentUserId, scope, d.now(), cursor, limit),
    );
  });

  app.get('/v1/home/summary', { preHandler: requireSession }, (request, reply) =>
    gated(d, request, reply, (readable, scope) => readHomeSummary(d.pool, readable, request.currentUserId, scope, d.now())),
  );
}
