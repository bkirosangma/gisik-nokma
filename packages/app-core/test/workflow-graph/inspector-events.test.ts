// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { SubmittedEvent } from '@gisik-nokma/domain';
import type { MakeSubmitted } from '../../src/submit.js';
import { parseEstimate, relabelEvents, removeLinkEvents, restoreLinkEvents, reworkEstimateEvent, waitForAllEvent } from '../../src/workflow-graph/inspector-events.js';
import { labelProblem, linkEventFor } from '../../src/workflow-graph/link-events.js';

let n = 0;
const make: MakeSubmitted = (seed): SubmittedEvent => ({ id: `e${(n += 1)}`, version: 1, actorId: 'me', origin: 'web', clientTime: '2026-10-03T00:00:00.000Z', ...seed });
const WS = 'ws1';
const pub = (id: string) => ({ id, draft: false });
const draft = (id: string) => ({ id, draft: true });

describe('link and field events written from the inspector (spec LK-2, LK-4, R42, ES-2, ES-5)', () => {
  it('29.264 a link lives on the stream the Drafts spec names: the source\'s, except a published source to a draft target, which goes on the DRAFT with `from`; control: the same pair with both published is plain', () => {
    expect(linkEventFor(make, WS, { source: pub('S'), target: pub('T') }, 'added', 'Yes')).toMatchObject({
      workspaceId: 'ws1',
      entity: { kind: 'ticket', id: 'S' },
      type: 'ticket.link_added',
      payload: { kind: 'leads_to', targetId: 'T', label: 'Yes' },
    });
    const intoDraft = linkEventFor(make, WS, { source: pub('S'), target: draft('D') }, 'added', ' Need more info ');
    expect(intoDraft).toMatchObject({ entity: { kind: 'ticket', id: 'D' }, payload: { kind: 'leads_to', targetId: 'D', from: 'S', label: 'Need more info' } });
    const out = linkEventFor(make, WS, { source: draft('D'), target: pub('T') }, 'added');
    expect(out.entity.id).toBe('D');
    expect(out.payload).toEqual({ kind: 'leads_to', targetId: 'T' });
    expect(linkEventFor(make, WS, { source: draft('D'), target: draft('E') }, 'added').entity.id).toBe('D');
    // removal never carries a label, and carries `from` on the draft side
    const gone = linkEventFor(make, WS, { source: pub('S'), target: draft('D') }, 'removed', 'ignored');
    expect(gone).toMatchObject({ type: 'ticket.link_removed', entity: { id: 'D' }, payload: { kind: 'leads_to', targetId: 'D', from: 'S' } });
    expect(gone.payload).not.toHaveProperty('label');
    // no label at all: the key is absent, never null
    expect(linkEventFor(make, WS, { source: pub('S'), target: pub('T') }, 'added').payload).toEqual({ kind: 'leads_to', targetId: 'T' });
  });

  it('29.264 relabel is remove then add in one batch; remove is one event; restore adds the old label back', () => {
    const link = { source: pub('S'), target: pub('T'), label: 'Yes' };
    const batch = relabelEvents(make, WS, link, 'Approved');
    expect(batch.map((e) => e.type)).toEqual(['ticket.link_removed', 'ticket.link_added']);
    expect(batch[1]!.payload).toEqual({ kind: 'leads_to', targetId: 'T', label: 'Approved' });
    expect(removeLinkEvents(make, WS, link).map((e) => e.type)).toEqual(['ticket.link_removed']);
    expect(restoreLinkEvents(make, WS, link)[0]!.payload).toEqual({ kind: 'leads_to', targetId: 'T', label: 'Yes' });
    expect(relabelEvents(make, WS, link, null)[1]!.payload).toEqual({ kind: 'leads_to', targetId: 'T' });
  });

  it('29.264 the switch writes true or null, never false; the rework estimate writes whole days or null', () => {
    expect(waitForAllEvent(make, WS, 'T', true)).toMatchObject({ workspaceId: 'ws1', entity: { kind: 'ticket', id: 'T' }, type: 'ticket.field_set' });
    expect(waitForAllEvent(make, WS, 'T', true).payload).toEqual({ fieldId: 'waitForAll', value: true });
    expect(waitForAllEvent(make, WS, 'T', false).payload).toEqual({ fieldId: 'waitForAll', value: null });
    expect(reworkEstimateEvent(make, WS, 'T', 3)).toMatchObject({ workspaceId: 'ws1', entity: { kind: 'ticket', id: 'T' }, type: 'ticket.field_set' });
    expect(reworkEstimateEvent(make, WS, 'T', 3).payload).toEqual({ fieldId: 'reworkEstimate', value: 3 });
    expect(reworkEstimateEvent(make, WS, 'T', null).payload).toEqual({ fieldId: 'reworkEstimate', value: null });
    expect(parseEstimate('')).toEqual({ ok: true, value: null });
    expect(parseEstimate('1')).toEqual({ ok: true, value: 1 });
    expect(parseEstimate(' 12 ')).toEqual({ ok: true, value: 12 });
    expect(parseEstimate('365')).toEqual({ ok: true, value: 365 });
    for (const bad of ['0', '366', '2.5', '-1', 'two', '1e2']) expect(parseEstimate(bad).ok, bad).toBe(false);
  });

  it('29.264 a Decision\'s branch needs a name that is unique after trim and case folding; an ordinary ticket\'s label is optional; 60 characters at most', () => {
    expect(labelProblem(null, [], true)).toBe('blank');
    expect(labelProblem('   ', [], true)).toBe('blank');
    expect(labelProblem('Yes', ['yes '], true)).toBe('duplicate');
    expect(labelProblem('Yes', ['No', null], true)).toBeNull();
    expect(labelProblem('x'.repeat(61), [], true)).toBe('too-long');
    expect(labelProblem('x'.repeat(60), [], true)).toBeNull();
    // the 60 is counted after the trim
    expect(labelProblem(` ${'x'.repeat(60)} `, [], true)).toBeNull();
    expect(labelProblem(null, [], false)).toBeNull();
    expect(labelProblem('Yes', ['Yes'], false)).toBeNull();
    // optional is not unbounded: an ordinary ticket's label is 60 at most too (spec LK-2)
    expect(labelProblem('x'.repeat(61), [], false)).toBe('too-long');
  });
});
