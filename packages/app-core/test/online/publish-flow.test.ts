import { describe, expect, it } from 'vitest';
import { createOnlineDataSource } from '../../src/online/online-data-source.js';
import { MappingError, mapPublishRefusal, mapPublishSuccess } from '../../src/online/mappers.js';

function answering(status: number, body: unknown) {
  const calls: Array<{ input: string; init?: RequestInit }> = [];
  const fetchImpl = async (input: string, init?: RequestInit) => {
    calls.push(init === undefined ? { input } : { input, init });
    return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
  };
  return { fetchImpl, calls };
}

const REFUSAL = {
  rule: 'draft.publish-refused',
  ticketId: 't2',
  cause: { rule: 'draft.parent-unpublished', reason: 'Its parent is still a draft.' },
};

describe('29.269 the publish mappers', () => {
  it('29.269 a success keeps the order the route answered in', () => {
    expect(mapPublishSuccess({ results: [{ ticketId: 't1', key: 'GN-1' }, { ticketId: 't2', key: 'GN-2' }] })).toEqual({
      ok: true,
      published: [{ ticketId: 't1', key: 'GN-1' }, { ticketId: 't2', key: 'GN-2' }],
    });
  });

  it('29.269 a success body without results is an error, not an empty publish; control: an empty list is a publish of nothing', () => {
    expect(() => mapPublishSuccess({})).toThrow(MappingError);
    expect(() => mapPublishSuccess({ results: [{ ticketId: 't1' }] })).toThrow(MappingError);
    expect(mapPublishSuccess({ results: [] })).toEqual({ ok: true, published: [] });
  });

  it('29.269 a refusal carries the draft, the underlying rule and its reason; another body is not a refusal', () => {
    expect(mapPublishRefusal(REFUSAL)).toEqual({ ok: false, ticketId: 't2', rule: 'draft.parent-unpublished', reason: 'Its parent is still a draft.' });
    expect(mapPublishRefusal({ rule: 'something.else' })).toBeNull();
    expect(mapPublishRefusal(undefined)).toBeNull();
    expect(mapPublishRefusal('nope')).toBeNull();
  });

  it('29.269 a refusal missing its cause still answers, with the rule it has and a plain reason', () => {
    expect(mapPublishRefusal({ rule: 'draft.publish-refused', ticketId: null })).toEqual({
      ok: false,
      ticketId: null,
      rule: 'draft.publish-refused',
      reason: 'The server refused it.',
    });
  });
});

describe('29.269 the publish door', () => {
  it('29.269 posts the ids in the order given to the drafts route and maps the answer', async () => {
    const { fetchImpl, calls } = answering(200, { results: [{ ticketId: 't1', key: 'GN-1' }] });
    const source = createOnlineDataSource({ baseUrl: 'http://server.test', fetchImpl });
    const result = await source.query.publishFlow('ws1', ['t1']);
    expect(result).toEqual({ ok: true, published: [{ ticketId: 't1', key: 'GN-1' }] });
    expect(calls[0]?.input).toBe('http://server.test/v1/workspaces/ws1/drafts/publish');
    expect(calls[0]?.init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ ticketIds: ['t1'] });
  });

  it('29.269 a 409 draft.publish-refused is data; control: a 409 with another body, a 500 and a 401 are thrown', async () => {
    const refused = createOnlineDataSource({ baseUrl: '', fetchImpl: answering(409, REFUSAL).fetchImpl });
    expect(await refused.query.publishFlow('ws1', ['t1', 't2'])).toEqual({ ok: false, ticketId: 't2', rule: 'draft.parent-unpublished', reason: 'Its parent is still a draft.' });
    // a 500 carrying the refusal's body is still thrown (only a 409 is read), and a 200 without `results` is thrown, not "nothing published"
    for (const [status, body] of [[409, { rule: 'other' }], [500, { error: 'boom' }], [401, {}], [500, REFUSAL], [200, {}]] as const) {
      const source = createOnlineDataSource({ baseUrl: '', fetchImpl: answering(status, body).fetchImpl });
      await expect(source.query.publishFlow('ws1', ['t1']), `${status} ${JSON.stringify(body)}`).rejects.toThrow();
    }
  });
});
