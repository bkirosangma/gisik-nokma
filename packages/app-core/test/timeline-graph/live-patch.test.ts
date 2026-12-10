import { describe, expect, it } from 'vitest';
import { domainRegistry, type TimelineEntry, type TimelineFlow, type TimelineFlowNode } from '@gisik-nokma/domain';
import { applyInputEvent, classifyEvent, EVENT_CLASS, type PatchableCore } from '../../src/timeline-graph/live-patch.js';

const WATCHED = /^(ticket|visibility|membership|project|note|attachment)\./;
/** Part 2's `FlowNode` as the index serves it (`TimelineFlowNode`, `flowNodeOf`'s output). */
const node = (id: string, over: Partial<TimelineFlowNode> = {}): TimelineFlowNode => ({
  id, typeId: 'task', stateId: 'todo', category: 'open', closed: false, trashed: false, draft: false, parentId: null, isDecision: false, outcome: null, passes: [],
  notTaken: null, waitForAll: false, started: false, rounds: 1, periods: [], explicitStart: null, explicitDue: null, estimate: 2, reworkEstimate: null,
  initialStateId: 'todo', firstTerminalStateId: 'done', ...over,
});
const entry = (id: string, flowId: string | null, segments: TimelineEntry['segments']): TimelineEntry => ({
  id, workspaceId: 'W', key: id, draft: false, kind: 'ticket', lane: 'P', segments, pin: { notes: 0, attachments: 0 }, resolution: null, category: 'open', flowId,
});
const core = (): PatchableCore => ({
  items: [
    entry('A', 'A', [{ start: '2026-10-05', end: '2026-10-06', pass: 1, type: 'planned' }]),
    entry('B', 'A', [{ start: '2026-10-07', end: '2026-10-08', pass: 1, type: 'planned' }]),
    entry('S', null, [{ start: '2026-10-20', end: '2026-10-21', pass: 1, type: 'planned' }]),
  ],
  flows: [{ id: 'A', workspaceId: 'W', truncated: false, nodes: [node('A', { explicitStart: '2026-10-05' }), node('B')], edges: [{ from: 'A', to: 'B', kind: 'leads_to', label: null }] } satisfies TimelineFlow],
  details: new Map(),
});
const ev = (type: string, entityId: string, payload: Record<string, unknown>) => ({ type, entityId, payload });
const TODAY = '2026-10-03';

describe('29.309 classification', () => {
  it('29.309 every watched registered type has a class (a new event cannot be silently ignored)', () => {
    const watched = domainRegistry.registrations().map((r) => r.type).filter((t) => WATCHED.test(t));
    expect(watched.length).toBeGreaterThan(10);
    expect(watched.filter((t) => EVENT_CLASS[t] === undefined)).toEqual([]);
    expect(classifyEvent('ticket.transitioned')).toBe('stale');
    expect(classifyEvent('ticket.field_set')).toBe('patch');
    expect(classifyEvent('comment.added')).toBe('ignore');
    expect(classifyEvent('ticket.some_future_type')).toBe('stale'); // unknown inside a watched prefix is stale, never ignore
    // the people events move who a Me scope holds: stale in the table itself, since `applyInputEvent`'s fall-through would hide a wrong row
    expect(classifyEvent('ticket.assigned')).toBe('stale');
    expect(classifyEvent('ticket.collaborator_added')).toBe('stale');
    expect(classifyEvent('ticket.link_added')).toBe('patch');
    for (const t of ['ticket.discarded', 'ticket.published', 'note.attached', 'note.detached', 'ticket.reparented', 'attachment.added']) expect(classifyEvent(t), t).toBe('stale');
    for (const t of ['ticket.ranked', 'note.renamed', 'note.body_set']) expect(classifyEvent(t), t).toBe('ignore');
  });
});

describe('29.309 applyInputEvent', () => {
  it('29.309 a longer estimate on a flow member re-plans: B moves to the day after A\'s new end; no request', () => {
    const r = applyInputEvent(core(), ev('ticket.field_set', 'A', { fieldId: 'estimate', value: 5 }), TODAY);
    expect(r.result).toBe('patched');
    expect(r.next.items.find((e) => e.id === 'A')?.segments[0]).toMatchObject({ start: '2026-10-05', end: '2026-10-09' });
    expect(r.next.items.find((e) => e.id === 'B')?.segments[0]?.start).toBe('2026-10-10'); // chained: the day after A's new end
    // control: the INPUT core is untouched (`core()` builds a fresh one, so asserting on a new call could never fail)
    const input = core();
    applyInputEvent(input, ev('ticket.field_set', 'A', { fieldId: 'estimate', value: 5 }), TODAY);
    expect(input.items.find((e) => e.id === 'B')?.segments[0]?.start).toBe('2026-10-07');
    expect(input.flows[0]?.nodes[0]?.estimate).toBe(2);
  });
  it('29.309 a held detail follows every patch: estimate, dueDate, waitForAll and basis are re-derived with the bars (control: a member without a held detail gains none)', () => {
    const det = (id: string) => ({ id, title: id, stateId: 's', stateName: 'S', assigneeId: null, dueDate: null, basis: 'explicit' as const, startsBeforePredecessor: false, round: 1, waitForAll: false, estimate: 2, passes: null });
    const withDetails = (): PatchableCore => ({ ...core(), details: new Map([['A', det('A')], ['B', det('B')]]) });
    const r = applyInputEvent(withDetails(), ev('ticket.field_set', 'A', { fieldId: 'estimate', value: 5 }), TODAY);
    expect(r.result).toBe('patched');
    expect(r.next.details.get('A')?.estimate).toBe(5);
    expect(r.next.details.get('B')?.basis).toBe('chained');
    const d = applyInputEvent(withDetails(), ev('ticket.field_set', 'B', { fieldId: 'dueDate', value: { date: '2026-10-22' } }), TODAY);
    expect(d.next.details.get('B')?.dueDate).toBe('2026-10-22');
    const w = applyInputEvent(withDetails(), ev('ticket.field_set', 'B', { fieldId: 'waitForAll', value: true }), TODAY);
    expect(w.next.details.get('B')?.waitForAll).toBe(true);
    expect(r.next.details.has('S')).toBe(false);
    expect(withDetails().details.get('A')?.estimate).toBe(2); // the input map is untouched
  });
  it('29.309 singleton, link removal, link between flows, assignee, collaborator and transitions are stale', () => {
    for (const e of [
      ev('ticket.field_set', 'S', { fieldId: 'dueDate', value: { date: '2026-10-22' } }),
      ev('ticket.link_removed', 'A', { kind: 'leads_to', targetId: 'B' }),
      ev('ticket.link_added', 'B', { kind: 'leads_to', targetId: 'S' }),
      ev('ticket.assigned', 'A', { assigneeId: 'U' }),
      ev('ticket.collaborator_added', 'A', { userId: 'U' }),
      ev('ticket.transitioned', 'A', { to: 'done' }),
    ]) expect(applyInputEvent(core(), e, TODAY).result, e.type).toBe('stale');
    // control (the case line's): the same dueDate change on a flow MEMBER patches, so the singleton's stale is the singleton's
    expect(applyInputEvent(core(), ev('ticket.field_set', 'B', { fieldId: 'dueDate', value: { date: '2026-10-22' } }), TODAY).result).toBe('patched');
  });
  it('29.309 a link filed on a draft\'s stream (from) or with a withheld end (null targetId) is stale, never a guessed edge', () => {
    expect(applyInputEvent(core(), ev('ticket.link_added', 'A', { kind: 'leads_to', targetId: 'B', from: 'A' }), TODAY).result).toBe('stale');
    expect(applyInputEvent(core(), ev('ticket.link_added', 'A', { kind: 'leads_to', targetId: null }), TODAY).result).toBe('stale');
  });
  it('29.309 a patch that would put a member on or off the tray is stale; a title is patched into details', () => {
    // clearing A's only dates and estimate leaves nothing to draw: the tray changes, which is a server page
    const clear = applyInputEvent(core(), ev('ticket.field_set', 'A', { fieldId: 'startDate', value: null }), TODAY);
    expect(clear.result).toBe('stale');
    const t = applyInputEvent({ ...core(), details: new Map([['A', { id: 'A', title: 'Old' } as never]]) }, ev('ticket.field_set', 'A', { fieldId: 'title', value: 'New' }), TODAY);
    expect(t.result).toBe('patched');
    expect(t.next.details.get('A')?.title).toBe('New');
  });
});
