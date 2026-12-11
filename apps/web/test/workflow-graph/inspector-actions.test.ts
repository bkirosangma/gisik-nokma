import { describe, expect, it, vi } from 'vitest';
import { readEdge, readNode, readOf } from '@gisik-nokma/app-core/workflow-graph/testing';
import { makeSubmittedFactory } from '@gisik-nokma/app-core';
import type { DataSource } from '@gisik-nokma/app-core';
import type { IngestResult } from '@gisik-nokma/domain';
import { makeInspectorActions } from '../../src/workflow-graph/inspector-actions.js';

const committed = (n: number): IngestResult => ({ status: 'committed', eventId: `e${n}`, seq: n, serverTime: '2026-10-03T00:00:00.000Z' });
const refused = (reason: string): IngestResult => ({ status: 'refused', eventId: 'x', rule: 'link.label-duplicate', reason });
const read = readOf([readNode('S', { kind: 'decision' }), readNode('T'), readNode('U', { draft: true })], [readEdge('S', 'T', 'Yes'), readEdge('S', 'U', 'No')]);

function actionsWith(answers: IngestResult[][]) {
  const ingest = vi.fn(async (_events: unknown[]) => answers.shift() ?? []);
  const dataSource = { ingest, query: {}, subscribe: () => () => undefined } as unknown as DataSource;
  const make = makeSubmittedFactory({ actorId: 'me', origin: 'web' });
  return { ingest, actions: makeInspectorActions({ dataSource, make, workspaceId: 'w1', read: () => read }) };
}

describe('29.266 the inspector\'s writes become events and say what went wrong', () => {
  it('29.266 relabel sends remove then add in ONE call; if the add is refused after the remove committed, the old link is put back and the reason is returned; control: both committed sends nothing more', async () => {
    const good = actionsWith([[committed(1), committed(2)]]);
    expect(await good.actions.relabel('S>T', 'Approved')).toEqual({ ok: true });
    expect(good.ingest).toHaveBeenCalledTimes(1);
    const sent = good.ingest.mock.calls[0]![0] as Array<{ type: string; payload: Record<string, unknown> }>;
    expect(sent.map((e) => e.type)).toEqual(['ticket.link_removed', 'ticket.link_added']);
    expect(sent[1]!.payload).toMatchObject({ label: 'Approved' });

    const bad = actionsWith([[committed(1), refused('Another branch of this decision already has that name.')], [committed(3)]]);
    expect(await bad.actions.relabel('S>T', 'No')).toEqual({ ok: false, message: 'Another branch of this decision already has that name.' });
    expect(bad.ingest).toHaveBeenCalledTimes(2);
    const restore = bad.ingest.mock.calls[1]![0] as Array<{ type: string; payload: Record<string, unknown> }>;
    expect(restore).toHaveLength(1);
    expect(restore[0]).toMatchObject({ type: 'ticket.link_added', payload: { kind: 'leads_to', targetId: 'T', label: 'Yes' } });

    // the restore refused too: the person is told the old link is gone
    const worse = actionsWith([[committed(1), refused('Another branch of this decision already has that name.')], [refused('You cannot edit this ticket.')]]);
    const lost = await worse.actions.relabel('S>T', 'No');
    expect(lost).toEqual({ ok: false, message: 'Another branch of this decision already has that name. The old link could not be put back: You cannot edit this ticket.' });
    // the remove itself refused: nothing to put back
    const first = actionsWith([[refused('You cannot edit this ticket.')]]);
    expect(await first.actions.relabel('S>T', 'x')).toEqual({ ok: false, message: 'You cannot edit this ticket.' });
    expect(first.ingest).toHaveBeenCalledTimes(1);
  });

  it('29.266 a link to a draft is removed and restored on the draft\'s own stream with `from`; an edge that left the flow answers a sentence and sends nothing', async () => {
    const run = actionsWith([[committed(1)], [committed(2)]]);
    const removed = await run.actions.removeLink('S>U');
    expect(removed).toEqual({ ok: true, undo: expect.any(Function) });
    const first = run.ingest.mock.calls[0]![0] as Array<{ type: string; entity: { id: string }; payload: unknown }>;
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ type: 'ticket.link_removed', entity: { id: 'U' }, payload: { kind: 'leads_to', targetId: 'U', from: 'S' } });
    if (!removed.ok || removed.undo === undefined) throw new Error('removeLink answered no undo');
    expect(await removed.undo()).toEqual({ ok: true });
    expect(run.ingest).toHaveBeenCalledTimes(2);
    const second = run.ingest.mock.calls[1]![0] as Array<{ type: string; entity: { id: string }; payload: unknown }>;
    expect(second[0]).toMatchObject({ type: 'ticket.link_added', entity: { id: 'U' }, payload: { from: 'S', label: 'No' } });
    const none = actionsWith([]);
    expect(await none.actions.removeLink('S>nothing')).toEqual({ ok: false, message: 'That link is no longer in this flow.' });
    expect(await none.actions.relabel('S>nothing', 'x')).toEqual({ ok: false, message: 'That link is no longer in this flow.' });
    expect(none.ingest).not.toHaveBeenCalled();
  });

  it('29.266 a transport failure and a short answer both come back as sentences, never as a thrown error', async () => {
    const dataSource = { ingest: vi.fn(async (_events: unknown[]): Promise<IngestResult[]> => { throw new Error('offline'); }), query: {}, subscribe: () => () => undefined } as unknown as DataSource;
    const actions = makeInspectorActions({ dataSource, make: makeSubmittedFactory({ actorId: 'me', origin: 'web' }), workspaceId: 'w1', read: () => read });
    expect(await actions.setWaitForAll('T', true)).toEqual({ ok: false, message: 'offline' });
    const silent = actionsWith([[]]);
    expect(await silent.actions.setWaitForAll('T', true)).toEqual({ ok: false, message: 'The server did not answer this change.' });
    // an envelope the server could not read is a sentence too
    const invalid = actionsWith([[{ status: 'invalid', eventId: null, code: 'invalid-payload', message: 'The rework estimate is not a whole number of days.' }]]);
    expect(await invalid.actions.setReworkEstimate('T', 4)).toEqual({ ok: false, message: 'The rework estimate is not a whole number of days.' });
    // control: a committed answer is done, and each write is its own field claim on the ticket's stream
    const fine = actionsWith([[committed(1)], [committed(2)]]);
    expect(await fine.actions.setWaitForAll('T', false)).toEqual({ ok: true });
    expect(await fine.actions.setReworkEstimate('T', 4)).toEqual({ ok: true });
    expect(fine.ingest.mock.calls.map((call) => call[0])).toMatchObject([
      [{ workspaceId: 'w1', entity: { kind: 'ticket', id: 'T' }, type: 'ticket.field_set', payload: { fieldId: 'waitForAll', value: null } }],
      [{ workspaceId: 'w1', entity: { kind: 'ticket', id: 'T' }, type: 'ticket.field_set', payload: { fieldId: 'reworkEstimate', value: 4 } }],
    ]);
  });
});
