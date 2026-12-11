import { describe, expect, it, vi } from 'vitest';
import { ReplicaGapError, type DataSource } from '@gisik-nokma/app-core';
import { decisionRead } from '@gisik-nokma/app-core/workflow-graph/testing';
import { makeDecideActions } from '../../src/workflow-graph/decide-actions.js';

const PLAN = { moves: [{ ticketId: 'B', kind: 'not-taken' as const }], hiddenMoves: false, started: [], blocked: null };

function rig(query: Partial<Record<'previewDecide' | 'decide', (...args: never[]) => Promise<unknown>>>, read = decisionRead()) {
  const dataSource = { ingest: async () => [], query, subscribe: () => () => undefined } as unknown as DataSource;
  return makeDecideActions({ dataSource, workspaceId: 'w1', read: () => read });
}

describe('29.283 the Decide actions (PS-6, DC-6)', () => {
  it('29.283 a preview and a write name the workspace and the decision and always send the outcome the read shows as `from`; closeStarted is sent only when something is to be closed', async () => {
    const previewDecide = vi.fn(async () => ({ ok: true as const, plan: PLAN }));
    const decide = vi.fn(async () => ({ ok: true as const, filed: ['ticket.decided'], pass: 1, revised: null }));
    const actions = rig({ previewDecide, decide } as never);
    expect(await actions.previewDecide('D', 'Yes')).toEqual({ ok: true, plan: PLAN });
    expect(previewDecide).toHaveBeenCalledWith('w1', 'D', { outcome: 'Yes', from: 'No' });
    expect(await actions.decide('D', 'Yes', [])).toEqual({ ok: true });
    expect(decide).toHaveBeenLastCalledWith('w1', 'D', { outcome: 'Yes', from: 'No' });
    await actions.decide('D', 'Yes', ['C', 'E']);
    expect(decide).toHaveBeenLastCalledWith('w1', 'D', { outcome: 'Yes', from: 'No', closeStarted: ['C', 'E'] });
    await actions.decide('D', null, []);
    expect(decide).toHaveBeenLastCalledWith('w1', 'D', { outcome: null, from: 'No' });
    // control: a Decision that has no outcome yet sends `from: null`, not a missing member
    const pending = decisionRead();
    pending.nodes = pending.nodes.map((n) => (n.id === 'D' ? { ...n, outcome: null } : n));
    await rig({ previewDecide } as never, pending).previewDecide('D', 'Yes');
    expect(previewDecide).toHaveBeenLastCalledWith('w1', 'D', { outcome: 'Yes', from: null });
  });

  it('29.283 finishStateId is sent only when the dry run asked for it: a named state or null (record only); control: omitted otherwise', async () => {
    const decide = vi.fn(async () => ({ ok: true as const, filed: ['ticket.decided'], pass: 1, revised: null }));
    const actions = rig({ decide } as never);
    await actions.decide('D', 'Yes', [], 'dropped');
    expect(decide).toHaveBeenLastCalledWith('w1', 'D', { outcome: 'Yes', from: 'No', finishStateId: 'dropped' });
    await actions.decide('D', 'Yes', [], null);
    expect(decide).toHaveBeenLastCalledWith('w1', 'D', { outcome: 'Yes', from: 'No', finishStateId: null });
    await actions.decide('D', 'Yes', []);
    expect(decide).toHaveBeenLastCalledWith('w1', 'D', { outcome: 'Yes', from: 'No' });
  });

  it('29.283 a refusal the route words comes back as its reason; a Decision that left the flow is a sentence and sends nothing', async () => {
    const refusal = { ok: false as const, rule: 'decision.stale-from', reason: 'The decision changed to Yes since you looked.' };
    const previewDecide = vi.fn(async () => refusal);
    const decide = vi.fn(async () => refusal);
    const actions = rig({ previewDecide, decide } as never);
    expect(await actions.previewDecide('D', 'Yes')).toEqual({ ok: false, message: 'The decision changed to Yes since you looked.' });
    expect(await actions.decide('D', 'Yes', [])).toEqual({ ok: false, message: 'The decision changed to Yes since you looked.' });
    previewDecide.mockClear();
    expect(await actions.previewDecide('missing', 'Yes')).toEqual({ ok: false, message: 'That decision is no longer in this flow.' });
    expect(await actions.decide('missing', 'Yes', [])).toEqual({ ok: false, message: 'That decision is no longer in this flow.' });
    expect(previewDecide).not.toHaveBeenCalled();
    expect(decide).toHaveBeenCalledTimes(1); // only the write for `D` above
  });

  it('29.283 offline is "Needs a connection."; any other failure is its own message; neither throws', async () => {
    const gap = rig({ previewDecide: async () => { throw new ReplicaGapError('previewDecide', []); }, decide: async () => { throw new ReplicaGapError('decide', []); } } as never);
    expect(await gap.previewDecide('D', 'Yes')).toEqual({ ok: false, message: 'Needs a connection.' });
    expect(await gap.decide('D', 'Yes', [])).toEqual({ ok: false, message: 'Needs a connection.' });
    const broken = rig({ previewDecide: async () => { throw new Error('boom'); }, decide: async () => { throw 'plain'; } } as never);
    expect(await broken.previewDecide('D', 'Yes')).toEqual({ ok: false, message: 'boom' });
    expect(await broken.decide('D', 'Yes', [])).toEqual({ ok: false, message: 'The choice could not be saved.' });
    const plain = rig({ previewDecide: async () => { throw 'plain'; } } as never);
    expect(await plain.previewDecide('D', 'Yes')).toEqual({ ok: false, message: 'The choice could not be checked.' });
  });
});
