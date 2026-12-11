// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { SubmittedEvent } from '@gisik-nokma/domain';
import type { MakeSubmitted } from '../../src/submit.js';
import { addLinkProblem, discardStepEvent, EMPTY_STEP_FORM, newStepEvents, publishOrder, publishRefusalText, stepFormHelper, stepFormTitle, validateStep } from '../../src/workflow-graph/step-events.js';
import { decisionRead, readEdge, readNode, readOf } from '../../src/workflow-graph/testing.js';

let n = 0;
const make: MakeSubmitted = (seed): SubmittedEvent => ({ id: `e${(n += 1)}`, version: 1, actorId: 'me', origin: 'web', clientTime: '2026-10-03T00:00:00.000Z', ...seed });

describe('creating a draft step (spec CR-1, CR-2, D-W3-9, D-W3-10)', () => {
  it('29.267 the form needs a title, a whole-day estimate, and for a Decision source a unique branch name; control: the same form for an ordinary source needs no label', () => {
    const read = decisionRead();
    const task = read.nodes.find((x) => x.id === 'C')!;
    const decision = read.nodes.find((x) => x.id === 'D')!;
    expect(validateStep(EMPTY_STEP_FORM, task, read)).toEqual({ ok: false, problems: { title: 'Give the step a title.' } });
    expect(validateStep({ ...EMPTY_STEP_FORM, title: 'Book a call', estimate: '400' }, task, read)).toMatchObject({ ok: false, problems: { estimate: 'Use a number of days from 1 to 365.' } });
    const ok = validateStep({ ...EMPTY_STEP_FORM, title: '  Book a call  ', estimate: '3', due: '2026-10-16' }, task, read);
    expect(ok).toEqual({ ok: true, value: { title: 'Book a call', kind: 'task', estimate: 3, start: null, due: '2026-10-16', label: null } });
    // D already leads out by Yes, No and Needs rework
    expect(validateStep({ ...EMPTY_STEP_FORM, title: 'Escalate' }, decision, read)).toMatchObject({ ok: false, problems: { label: 'Give this branch a name, such as Yes or No.' } });
    expect(validateStep({ ...EMPTY_STEP_FORM, title: 'Escalate', label: ' yes ' }, decision, read)).toMatchObject({ ok: false, problems: { label: 'Another branch of this decision already has that name.' } });
    expect(validateStep({ ...EMPTY_STEP_FORM, title: 'Escalate', label: ' Need more info ' }, decision, read)).toMatchObject({ ok: true, value: { label: 'Need more info' } });
  });

  it('29.267 a new step is a draft born in the source\'s project and parent, with the link on the DRAFT\'s stream; a draft source files the link on its own stream; the form says what it will do', () => {
    const read = decisionRead();
    const source = { ...read.nodes.find((x) => x.id === 'C')!, projectId: 'p9', parentId: 'story1' };
    const value = { title: 'Book a call', kind: 'decision' as const, estimate: 3, start: '2026-10-10', due: null, label: null };
    const [created, link] = newStepEvents(make, 'w1', 'NEW1', value, source);
    expect(created).toMatchObject({
      workspaceId: 'w1',
      entity: { kind: 'ticket', id: 'NEW1' },
      type: 'ticket.created',
      payload: { typeId: 'decision', projectId: 'p9', parentId: 'story1', title: 'Book a call', start: 'backlog', priority: 'P2', draft: true, estimate: 3, startDate: { date: '2026-10-10' } },
    });
    expect(created!.payload).not.toHaveProperty('dueDate');
    expect(link).toMatchObject({ type: 'ticket.link_added', entity: { id: 'NEW1' }, payload: { kind: 'leads_to', targetId: 'NEW1', from: 'C' } });
    const task = newStepEvents(make, 'w1', 'NEW2', { ...value, kind: 'task', estimate: null, start: null }, source)[0]!;
    expect(task.payload).toMatchObject({ typeId: 'task' });
    expect(task.payload).not.toHaveProperty('estimate');
    expect(task.payload).not.toHaveProperty('startDate');
    // after a draft: the link is plain, on the source draft's stream
    const draftSource = read.nodes.find((x) => x.id === 'G')!;
    const [, plain] = newStepEvents(make, 'w1', 'NEW3', value, draftSource);
    expect(plain).toMatchObject({ entity: { id: 'G' }, payload: { kind: 'leads_to', targetId: 'NEW3' } });
    expect(plain!.payload).not.toHaveProperty('from');
    // a Decision source labels the branch
    const [, labelled] = newStepEvents(make, 'w1', 'NEW4', { ...value, label: 'Need more info' }, read.nodes.find((x) => x.id === 'D')!);
    expect(labelled!.payload).toMatchObject({ label: 'Need more info', from: 'D' });
    const discard = discardStepEvent(make, 'w1', 'NEW1');
    expect(discard).toMatchObject({ type: 'ticket.discarded', entity: { kind: 'ticket', id: 'NEW1' } });
    expect(discard.payload).toEqual({});
    expect(stepFormTitle(source)).toBe('New draft after GN-165');
    expect(stepFormHelper(source)).toBe('Starts when GN-165 is done, unless you give it dates.');
    expect(stepFormTitle(draftSource)).toBe('New draft after Draft');
  });

  it('29.267 a link dragged between tickets is refused before it is sent when it is to itself, a repeat, or an unnamed Decision branch; control: a new pair with a name passes', () => {
    const read = decisionRead();
    expect(addLinkProblem(read, 'C', 'C', null)).toBe('A ticket cannot lead to itself.');
    expect(addLinkProblem(read, 'A', 'D', null)).toBe('GN-161 already leads to GN-162.');
    // F does not lead back to E, so only the forward check can find this repeat (A and D are joined both ways by the loop)
    expect(addLinkProblem(read, 'E', 'F', null)).toBe('GN-166 already leads to GN-168.');
    // control: C blocks F, and a blocks link is not a leads_to repeat
    expect(addLinkProblem(read, 'C', 'F', null)).toBeNull();
    expect(addLinkProblem(read, 'D', 'F', null)).toBe('Give this branch a name, such as Yes or No.');
    expect(addLinkProblem(read, 'D', 'F', 'No')).toBe('Another branch of this decision already has that name.');
    expect(addLinkProblem(read, 'D', 'F', 'Maybe')).toBeNull();
    expect(addLinkProblem(read, 'S', 'F', null)).toBeNull();
    expect(addLinkProblem(read, 'S', 'gone', null)).toBe('That ticket is no longer in this flow.');
  });
});

describe('publishing a flow (spec CR-3, Drafts R51)', () => {
  const drafts = () =>
    readOf(
      [
        readNode('A'),
        readNode('c1', { draft: true, parentId: 'p1', title: 'Child first' }),
        readNode('p1', { draft: true, title: 'Parent second' }),
        readNode('z', { draft: true, parentId: 'A', title: 'Under a published ticket' }),
      ],
      [readEdge('A', 'c1'), readEdge('c1', 'p1'), readEdge('p1', 'z')],
    );

  it('29.269 drafts publish in flow order with every draft after its own unpublished parent; control: a published parent does not move its child', () => {
    expect(publishOrder(drafts())).toEqual(['p1', 'c1', 'z']);
    expect(publishOrder(decisionRead())).toEqual(['G']);
    expect(publishOrder(readOf([readNode('A')], []))).toEqual([]);
    // flow order wins when nothing forces a move
    const plain = readOf([readNode('a', { draft: true }), readNode('b', { draft: true })], [readEdge('a', 'b')]);
    expect(publishOrder(plain)).toEqual(['a', 'b']);
    // flow order is `read.order`, not the order the nodes arrive in
    const listed = readOf([readNode('b', { draft: true }), readNode('a', { draft: true })], [readEdge('a', 'b')], { order: ['a', 'b'] });
    expect(publishOrder(listed)).toEqual(['a', 'b']);
    // a draft missing from `order` still publishes, last
    const missing = { ...plain, order: ['a'] };
    expect(publishOrder(missing)).toEqual(['a', 'b']);
  });

  it('29.269 a refusal names the draft by its title and the rule\'s reason; a draft that is no longer in the read is "A draft"', () => {
    const read = drafts();
    expect(publishRefusalText(read, { ticketId: 'c1', rule: 'draft.parent-unpublished', reason: 'Publish the parent first.' })).toBe(
      '"Child first" can\'t be published, so nothing was published. Publish the parent first.',
    );
    expect(publishRefusalText(read, { ticketId: 'gone', rule: 'x', reason: 'Because.' })).toBe("A draft can't be published, so nothing was published. Because.");
    expect(publishRefusalText(read, { ticketId: null, rule: 'x', reason: 'Because.' })).toBe("A draft can't be published, so nothing was published. Because.");
  });
});
