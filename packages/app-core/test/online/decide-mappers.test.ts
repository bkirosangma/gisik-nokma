// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MappingError } from '../../src/wire-readers.js';
import { mapDecideFiled, mapDecidePlan, mapDecideRefusal } from '../../src/online/mappers.js';

const PLAN = { moves: [{ ticketId: 'C', kind: 'not-taken' }, { ticketId: 'A', kind: 'reopen' }], hiddenMoves: true, started: ['C'], blocked: { ticketId: null, reason: 'child-open', sentence: 'This choice cannot be applied: a step you cannot see is blocking it.' } };

describe('29.279 the Decide door\'s mappers', () => {
  it('29.279 a plan is checked member by member and keeps its order; control: a plan with nothing in it is valid', () => {
    expect(mapDecidePlan(PLAN)).toEqual(PLAN);
    expect(mapDecidePlan({ moves: [], hiddenMoves: false, started: [], blocked: null })).toEqual({ moves: [], hiddenMoves: false, started: [], blocked: null });
    expect(mapDecidePlan({ ...PLAN, blocked: { ticketId: 'X', reason: 'parent-finished', sentence: 'This choice cannot be applied: parent-finished.' } }).blocked).toEqual({ ticketId: 'X', reason: 'parent-finished', sentence: 'This choice cannot be applied: parent-finished.' });
    for (const [label, bad] of [
      ['moves', { ...PLAN, moves: undefined }],
      ['a move kind', { ...PLAN, moves: [{ ticketId: 'C', kind: 'delete' }] }],
      ['hiddenMoves', { ...PLAN, hiddenMoves: 'no' }],
      ['started', { ...PLAN, started: [1] }],
      ['blocked.reason', { ...PLAN, blocked: { ticketId: 'X', sentence: 's' } }],
      ['blocked.sentence', { ...PLAN, blocked: { ticketId: 'X', reason: 'x' } }],
      ['blocked.ticketId', { ...PLAN, blocked: { ticketId: 4, reason: 'x', sentence: 's' } }],
      ['blocked absent', { ...PLAN, blocked: undefined }], // absent is not null: a body without `blocked` is not "nothing blocks"
    ] as const) expect(() => mapDecidePlan(bad), label).toThrow(MappingError);
    expect(() => mapDecidePlan(null)).toThrow(MappingError);
  });

  it('29.279 a plan may carry the finishing question; absent stays absent, and a malformed one is an error', () => {
    const finish = { options: [{ id: 'dropped', name: 'Dropped' }] };
    expect(mapDecidePlan({ ...PLAN, finish })).toEqual({ ...PLAN, finish });
    expect(mapDecidePlan({ ...PLAN, finish: { options: [] } }).finish).toEqual({ options: [] });
    expect('finish' in mapDecidePlan(PLAN)).toBe(false);
    for (const bad of [{ options: [{ id: 'd' }] }, { options: 'x' }, {}, null]) expect(() => mapDecidePlan({ ...PLAN, finish: bad })).toThrow(MappingError);
  });

  it('29.279 a write answers what was filed, its pass and the revision it made; a body without them is an error', () => {
    expect(mapDecideFiled({ filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: null })).toEqual({ filed: ['ticket.decided', 'ticket.transitioned'], pass: 1, revised: null });
    expect(mapDecideFiled({ filed: ['ticket.decided'], pass: 2, revised: { from: 'Yes', to: null } })).toEqual({ filed: ['ticket.decided'], pass: 2, revised: { from: 'Yes', to: null } });
    expect(() => mapDecideFiled({})).toThrow(MappingError);
    expect(() => mapDecideFiled({ filed: [3], pass: 1, revised: null })).toThrow(MappingError);
    expect(() => mapDecideFiled({ filed: [], revised: null })).toThrow(MappingError); // no pass
    expect(() => mapDecideFiled({ filed: [], pass: 1.5, revised: null })).toThrow(MappingError); // a pass is a whole number
    expect(() => mapDecideFiled({ filed: [], pass: 1 })).toThrow(MappingError); // no revised (null is a value, absent is not)
    expect(() => mapDecideFiled({ filed: [], pass: 1, revised: { from: 'Yes' } })).toThrow(MappingError);
  });

  it('29.279 a 409 or 422 with the route\'s rule and reason is data, a 404 is "no longer here", and every other status or body is not (the caller rethrows)', () => {
    expect(mapDecideRefusal(422, { rule: 'decision.cascade-blocked', reason: 'GN-12 has an open child.' })).toEqual({ ok: false, rule: 'decision.cascade-blocked', reason: 'GN-12 has an open child.' });
    expect(mapDecideRefusal(409, { rule: 'decision.stale-from', message: 'The decision changed to No since you looked.' })).toEqual({ ok: false, rule: 'decision.stale-from', reason: 'The decision changed to No since you looked.' });
    expect(mapDecideRefusal(404, { error: 'not_found' })).toEqual({ ok: false, rule: 'decision.not-found', reason: 'That decision is no longer here.' });
    expect(mapDecideRefusal(404, undefined)).toMatchObject({ ok: false });
    for (const [status, body] of [[500, { rule: 'x', reason: 'y' }], [401, {}], [422, 'text'], [422, { rule: 'x' }], [409, null], [400, { rule: 'x', reason: 'y' }]] as const) {
      expect(mapDecideRefusal(status, body), `${status} ${JSON.stringify(body)}`).toBeNull();
    }
  });
});
