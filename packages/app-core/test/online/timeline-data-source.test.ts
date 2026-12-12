import { describe, expect, it } from 'vitest';
import { createOnlineDataSource } from '../../src/online/online-data-source.js';
import { MappingError } from '../../src/online/mappers.js';
import { REPLICA_GAPS } from '../../src/replica/replica-data-source.js';

function recordingFetch(answers: Record<string, unknown>) {
  const calls: string[] = [];
  const fetchImpl = async (input: string) => {
    calls.push(input);
    const path = input.replace(/^https?:\/\/[^/]+/, '').split('?')[0] ?? '';
    const body = answers[path];
    return { ok: body !== undefined, status: body === undefined ? 404 : 200, json: async () => body } as Response;
  };
  return { fetchImpl, calls };
}
const entry = (over: Record<string, unknown> = {}) => ({
  id: '01HZ0000000000000000000001', workspaceId: 'W', key: 'GN-1', draft: false, kind: 'ticket', lane: 'P',
  segments: [{ start: '2026-10-05', end: '2026-10-07', pass: 1, type: 'planned' }], pin: { notes: 0, attachments: 0 },
  resolution: null, category: 'open', flowId: null, ...over,
});
const index = (over: Record<string, unknown> = {}) => ({ today: '2026-10-03', asOf: { W1: 7, W2: 9 }, items: [entry()], flows: [], tray: { count: 0 }, truncated: null, ...over });
const scope = { workspaceIds: ['W2', 'W1'], projectIds: [], mine: true };

describe('29.308 timeline reads', () => {
  it('29.308 GETs the canonical URLs; a 404 is null', async () => {
    const { fetchImpl, calls } = recordingFetch({
      '/v1/timeline/index': index(), '/v1/timeline/chunk': { items: [], nextCursor: null }, '/v1/timeline/tray': { items: [], nextCursor: null },
    });
    const source = createOnlineDataSource({ baseUrl: 'http://s.test', fetchImpl });
    await source.query.getTimelineIndex(scope);
    await source.query.getTimelineChunk(scope, { from: '2026-10-05', to: '2026-11-01' }, 'C1');
    await source.query.getTimelineTray(scope);
    expect(calls[0]).toBe('http://s.test/v1/timeline/index?ws=W1,W2&mine=1');
    expect(calls[1]).toBe('http://s.test/v1/timeline/chunk?ws=W1,W2&mine=1&from=2026-10-05&to=2026-11-01&cursor=C1');
    expect(calls[2]).toBe('http://s.test/v1/timeline/tray?ws=W1,W2&mine=1');
    expect(await source.query.getHomeSummary(scope)).toBeNull(); // no /v1/home/summary answer: the 404 affordance
    expect(calls[3]).toBe('http://s.test/v1/home/summary?ws=W1,W2&mine=1');
  });

  it('29.308 corrupt bodies are MappingErrors; control: the clean body maps', async () => {
    const bad = [
      index({ items: [entry({ segments: [{ start: '2026-10-05', end: '2026-10-07', pass: 1, type: 'bogus' }] })] }),
      index({ items: [entry({ pin: true })] }),
      (({ today: _t, ...rest }) => rest)(index()),
      (({ asOf: _a, ...rest }) => rest)(index()), // a missing cut is never guessed as 0 (D-W4-23)
      index({ asOf: { W1: 'seven' } }),
      index({ flows: [{ id: 'F', workspaceId: 'W', truncated: false, nodes: [{ kind: 'ticket' }], edges: [] }] }),
    ];
    for (const body of bad) {
      const { fetchImpl } = recordingFetch({ '/v1/timeline/index': body });
      await expect(createOnlineDataSource({ baseUrl: '', fetchImpl }).query.getTimelineIndex(scope)).rejects.toBeInstanceOf(MappingError);
    }
    const { fetchImpl } = recordingFetch({ '/v1/timeline/index': index() });
    const ok = await createOnlineDataSource({ baseUrl: '', fetchImpl }).query.getTimelineIndex(scope);
    expect(ok?.items[0]?.pin).toEqual({ notes: 0, attachments: 0 });
    // 29.329: the `+N earlier` summary's count survives the mapper; control: an ordinary segment carries no `earlier` key
    const sum = { start: '2026-09-01', end: '2026-09-04', pass: 0, type: 'actual', earlier: 2 };
    const withSum = await createOnlineDataSource({ baseUrl: '', fetchImpl: recordingFetch({ '/v1/timeline/index': index({ items: [entry({ segments: [sum, entry().segments[0]] })] }) }).fetchImpl }).query.getTimelineIndex(scope);
    expect(withSum?.items[0]?.segments[0]).toEqual(sum);
    expect('earlier' in (withSum?.items[0]?.segments[1] ?? {})).toBe(false);
  });

  it('29.308 a hidden Decision\'s resolution keeps its absent outcome (never invented); a visible one keeps it', async () => {
    const hidden = entry({ resolution: { kind: 'not-taken', decisionTicketId: null, pass: 1 } });
    const seen = entry({ id: '01HZ0000000000000000000002', resolution: { kind: 'not-taken', decisionTicketId: 'D1', outcome: 'Ship', pass: 1 } });
    const { fetchImpl } = recordingFetch({ '/v1/timeline/index': index({ items: [hidden, seen] }) });
    const got = await createOnlineDataSource({ baseUrl: '', fetchImpl }).query.getTimelineIndex(scope);
    expect(got?.items[0]?.resolution).toEqual({ kind: 'not-taken', decisionTicketId: null, pass: 1 });
    expect(Object.prototype.hasOwnProperty.call(got?.items[0]?.resolution ?? {}, 'outcome')).toBe(false);
    expect(got?.items[1]?.resolution).toEqual({ kind: 'not-taken', decisionTicketId: 'D1', outcome: 'Ship', pass: 1 });
  });

  it('29.308 the replica refuses all four, and REPLICA_GAPS lists them', () => {
    for (const m of ['getTimelineIndex', 'getTimelineChunk', 'getTimelineTray', 'getHomeSummary']) {
      expect(Object.keys(REPLICA_GAPS)).toContain(m);
      expect(REPLICA_GAPS[m]?.some((a) => /roster|attachment/i.test(a.because))).toBe(true);
    }
    // the absences themselves, exactly; that the replica METHODS reject is 12.185's enumerated list
    expect(REPLICA_GAPS['getTimelineIndex']?.map((a) => a.field)).toEqual(['TimelineEntry.pin', 'HomeSummaryResponse.counts.members', 'scope']);
    const rows = REPLICA_GAPS['getHomeSummary'] ?? [];
    expect(rows.find((r) => r.field === 'HomeSummaryResponse.counts.members')?.because).toMatch(/roster/);
    expect(rows.find((r) => r.field === 'TimelineEntry.pin')?.because).toMatch(/attachment/);
  });
});
