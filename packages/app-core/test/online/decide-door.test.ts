// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decideDoor } from '../../src/online/decide-door.js';
import { HttpError, type HttpClient } from '../../src/online/http.js';
import { MappingError } from '../../src/wire-readers.js';

const PLAN = { moves: [{ ticketId: 'C', kind: 'not-taken' }], hiddenMoves: false, started: [], blocked: null };

/** A client that answers (or throws) what it is given and records the posts. */
function client(answer: () => unknown) {
  const posts: Array<{ path: string; body: unknown }> = [];
  const http = {
    post: async (path: string, body: unknown) => {
      posts.push({ path, body });
      return answer();
    },
  } as unknown as HttpClient;
  return { door: decideDoor(http), posts };
}

describe('29.279 the Decide door', () => {
  it('29.279 a preview posts the request with dryRun to the ticket\'s decide path and answers the plan; control: a decide posts without dryRun', async () => {
    const { door, posts } = client(() => ({ plan: PLAN }));
    const preview = await door.previewDecide('w1', 'D', { outcome: 'Yes', from: null, closeStarted: ['C'] });
    expect(preview).toEqual({ ok: true, plan: PLAN });
    expect(posts[0]).toEqual({ path: '/v1/workspaces/w1/tickets/D/decide', body: { outcome: 'Yes', from: null, closeStarted: ['C'], dryRun: true } });
    const filed = client(() => ({ filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: null }));
    expect(await filed.door.decide('w1', 'D', { outcome: 'No' })).toEqual({ ok: true, filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: null });
    expect(filed.posts[0]!.body).toEqual({ outcome: 'No' });
    await filed.door.decide('w1', 'D', { outcome: 'No', finishStateId: null });
    expect(filed.posts[1]!.body).toEqual({ outcome: 'No', finishStateId: null }); // record only travels as an explicit null
  });

  it('29.279 a refusal the route words comes back as data for both calls; a missing decision is "no longer here"', async () => {
    const stale = client(() => {
      throw new HttpError(409, 'p', { rule: 'decision.stale-from', reason: 'The decision changed to No since you looked.' });
    });
    expect(await stale.door.decide('w1', 'D', { outcome: 'Yes', from: 'Yes' })).toEqual({ ok: false, rule: 'decision.stale-from', reason: 'The decision changed to No since you looked.' });
    expect(await stale.door.previewDecide('w1', 'D', { outcome: 'Yes' })).toMatchObject({ ok: false, rule: 'decision.stale-from' });
    const gone = client(() => {
      throw new HttpError(404, 'p', { error: 'not_found' });
    });
    expect(await gone.door.decide('w1', 'D', { outcome: 'Yes' })).toMatchObject({ ok: false, rule: 'decision.not-found' });
  });

  it('29.279 everything else is thrown: a 500, a 401, a 422 that is not a refusal, a transport failure, a plan or a filed list that cannot be read', async () => {
    for (const make of [
      () => new HttpError(500, 'p', { error: 'boom' }),
      () => new HttpError(401, 'p', {}),
      () => new HttpError(422, 'p', 'text'),
      () => new Error('network down'),
    ]) {
      const error = make(); // the SAME error comes out: a door that wrapped or replaced it would hide the status a caller acts on
      const failing = client(() => {
        throw error;
      });
      await expect(failing.door.decide('w1', 'D', { outcome: 'Yes' })).rejects.toBe(error);
      await expect(failing.door.previewDecide('w1', 'D', { outcome: 'Yes' })).rejects.toBe(error);
    }
    await expect(client(() => ({ plan: { moves: 3 } })).door.previewDecide('w1', 'D', { outcome: 'Yes' })).rejects.toThrow(MappingError);
    await expect(client(() => ({})).door.previewDecide('w1', 'D', { outcome: 'Yes' })).rejects.toThrow(MappingError);
    await expect(client(() => ({})).door.decide('w1', 'D', { outcome: 'Yes' })).rejects.toThrow(MappingError);
  });
});
