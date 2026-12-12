import { describe, expect, it, vi } from 'vitest';
import { decisionRead, readEdge, readNode, readOf } from '@gisik-nokma/app-core/workflow-graph/testing';
import { makeSubmittedFactory, ReplicaGapError } from '@gisik-nokma/app-core';
import type { DataSource } from '@gisik-nokma/app-core';
import type { IngestResult } from '@gisik-nokma/domain';
import { makeStepActions } from '../../src/workflow-graph/step-actions.js';

const committed = (n: number): IngestResult => ({ status: 'committed', eventId: `e${n}`, seq: n, serverTime: '2026-10-03T00:00:00.000Z' });
const refused = (reason: string): IngestResult => ({ status: 'refused', eventId: 'x', rule: 'r', reason });
const value = { title: 'Book a call', kind: 'task' as const, estimate: null, start: null, due: null, label: null };

function build(answers: IngestResult[][], publish?: (ids: string[]) => Promise<unknown>, read = decisionRead()) {
  const ingest = vi.fn(async (_events: unknown[]) => answers.shift() ?? []);
  const publishFlow = vi.fn(async (_ws: string, ids: string[]) => publish?.(ids));
  const dataSource = { ingest, query: { publishFlow }, subscribe: () => () => undefined } as unknown as DataSource;
  // NEW1, NEW2, …: a second id minted for the link or the discard names a ticket that was never created
  let minted = 0;
  const actions = makeStepActions({ dataSource, make: makeSubmittedFactory({ actorId: 'me', origin: 'web' }), workspaceId: 'w1', read: () => read, newId: () => `NEW${(minted += 1)}` });
  return { ingest, publishFlow, actions };
}
type Sent = Array<{ type: string; entity: { id: string }; payload: Record<string, unknown> }>;

describe('29.268 creating a step is two events, and a refusal leaves nothing behind', () => {
  it('29.268 the draft and its link go in ONE call, in that order; control: a created draft with an accepted link sends nothing more', async () => {
    const run = build([[committed(1), committed(2)]]);
    expect(await run.actions.createStep('C', value)).toEqual({ ok: true });
    expect(run.ingest).toHaveBeenCalledTimes(1);
    const sent = run.ingest.mock.calls[0]![0] as Sent;
    expect(sent.map((e) => e.type)).toEqual(['ticket.created', 'ticket.link_added']);
    expect(sent[0]!.entity.id).toBe('NEW1');
    expect(sent[1]!.payload).toMatchObject({ targetId: 'NEW1', from: 'C' });
  });

  it('29.268 the link refused after the draft committed discards the draft and returns the reason; the draft refused sends no discard; a missing source sends nothing', async () => {
    const orphan = build([[committed(1), refused('A task cannot sit under a task.')], [committed(3)]]);
    expect(await orphan.actions.createStep('C', value)).toEqual({ ok: false, message: 'A task cannot sit under a task.' });
    expect(orphan.ingest).toHaveBeenCalledTimes(2);
    expect((orphan.ingest.mock.calls[1]![0] as Sent)[0]).toMatchObject({ type: 'ticket.discarded', entity: { id: 'NEW1' } });
    const first = build([[refused('Guests cannot create tickets.'), refused('That ticket does not exist.')]]);
    expect(await first.actions.createStep('C', value)).toEqual({ ok: false, message: 'Guests cannot create tickets.' });
    expect(first.ingest).toHaveBeenCalledTimes(1);
    const none = build([]);
    expect(await none.actions.createStep('missing', value)).toEqual({ ok: false, message: 'That ticket is no longer in this flow.' });
    expect(none.ingest).not.toHaveBeenCalled();
  });

  it('29.268 a link between existing tickets is checked first and filed on the right stream; a repeat or a self-link sends nothing', async () => {
    const read = readOf([readNode('P'), readNode('Q', { draft: true }), readNode('R')], [readEdge('P', 'R')], { rootId: 'P' });
    const ok = build([[committed(1)]], undefined, read);
    expect(await ok.actions.addLink('P', 'Q', null)).toEqual({ ok: true });
    expect((ok.ingest.mock.calls[0]![0] as Sent)[0]).toMatchObject({ entity: { id: 'Q' }, payload: { from: 'P', targetId: 'Q' } });
    const repeat = build([], undefined, read);
    expect(await repeat.actions.addLink('P', 'R', null)).toEqual({ ok: false, message: 'GN-P already leads to GN-R.' });
    expect(await repeat.actions.addLink('P', 'P', null)).toEqual({ ok: false, message: 'A ticket cannot lead to itself.' });
    expect(repeat.ingest).not.toHaveBeenCalled();
    // a Decision's named branch between two published tickets: on the Decision's own stream, with its label and no `from`
    const branch = build([[committed(1)]]);
    expect(await branch.actions.addLink('D', 'F', 'Maybe')).toEqual({ ok: true });
    const named = (branch.ingest.mock.calls[0]![0] as Sent)[0]!;
    expect(named).toMatchObject({ type: 'ticket.link_added', entity: { id: 'D' }, payload: { kind: 'leads_to', targetId: 'F', label: 'Maybe' } });
    expect(named.payload).not.toHaveProperty('from');
    // the server's refusal is the answer
    const no = build([[refused('Guests cannot link tickets.')]], undefined, read);
    expect(await no.actions.addLink('P', 'Q', null)).toEqual({ ok: false, message: 'Guests cannot link tickets.' });
  });
});

describe('29.269 publishing sends the drafts parent first and says why it was refused', () => {
  const read = readOf(
    [readNode('A'), readNode('c1', { draft: true, parentId: 'p1', title: 'Child first' }), readNode('p1', { draft: true, title: 'Parent second' })],
    [readEdge('A', 'c1'), readEdge('c1', 'p1')],
  );

  it('29.269 the ids go in publish order and a success reports the count; control: no drafts is a sentence and nothing is sent', async () => {
    const run = build([], async () => ({ ok: true, published: [{ ticketId: 'p1', key: 'GN-1' }, { ticketId: 'c1', key: 'GN-2' }] }), read);
    expect(await run.actions.publishFlow()).toEqual({ ok: true, published: 2 });
    expect(run.publishFlow).toHaveBeenCalledWith('w1', ['p1', 'c1']);
    const none = build([], undefined, readOf([readNode('A')], []));
    expect(await none.actions.publishFlow()).toEqual({ ok: false, message: 'There are no drafts in this flow.' });
    expect(none.publishFlow).not.toHaveBeenCalled();
  });

  it('29.269 a refusal is worded with the draft\'s title; offline is "Needs a connection."; any other failure keeps its own words', async () => {
    const refusedRun = build([], async () => ({ ok: false, ticketId: 'c1', rule: 'draft.parent-unpublished', reason: 'Publish the parent first.' }), read);
    expect(await refusedRun.actions.publishFlow()).toEqual({ ok: false, message: '"Child first" can\'t be published, so nothing was published. Publish the parent first.' });
    // `ReplicaGapError(method, absences)` maps `absences` in its message (`replica-data-source.ts:97-105`): a one-argument construction throws a TypeError
    const offline = build([], async () => { throw new ReplicaGapError('publishFlow', []); }, read);
    expect(await offline.actions.publishFlow()).toEqual({ ok: false, message: 'Needs a connection.' });
    const broken = build([], async () => { throw new Error('HTTP 500'); }, read);
    expect(await broken.actions.publishFlow()).toEqual({ ok: false, message: 'HTTP 500' });
  });
});
