import { DECISION_TYPE_ID, type FlowNodeRead, type FlowRead, type SubmittedEvent } from '@gisik-nokma/domain';
import type { MakeSubmitted } from '../submit.js';
import { parseEstimate } from './inspector-events.js';
import { labelProblem, LABEL_PROBLEM_COPY, linkEventFor } from './link-events.js';
import { nodeLabel } from './flow-sentences.js';

/** The birth priority every client sends (`create-ticket-flow.tsx` never leaves it to the wire's absence fallback). */
export const NEW_STEP_PRIORITY = 'P2';
export const TASK_TYPE_ID = 'task';

export type StepForm = { title: string; kind: 'task' | 'decision'; estimate: string; start: string; due: string; label: string };
export const EMPTY_STEP_FORM: StepForm = { title: '', kind: 'task', estimate: '', start: '', due: '', label: '' };

/** What the form sends once it is valid. `label` is the outcome label of the source Decision's new branch, else `null`. */
export type StepValue = { title: string; kind: 'task' | 'decision'; estimate: number | null; start: string | null; due: string | null; label: string | null };
export type StepProblems = Partial<Record<'title' | 'estimate' | 'label', string>>;

export const stepFormTitle = (source: Pick<FlowNodeRead, 'key' | 'draft'>): string => `New draft after ${nodeLabel(source)}`;
export const stepFormHelper = (source: Pick<FlowNodeRead, 'key' | 'draft'>): string => `Starts when ${nodeLabel(source)} is done, unless you give it dates.`;

/** The labels the source Decision already uses: the new branch's name must be unique among them (LK-3.3). */
export function siblingLabels(read: FlowRead, sourceId: string): Array<string | null> {
  return read.edges.filter((e) => e.kind === 'leads_to' && e.from === sourceId).map((e) => e.label);
}

/**
 * CR-1: Title required; Estimate whole days 1 to 365 or blank; when the source is a Decision the form first asks the outcome
 * label, required and unique among that Decision's branches. Start and Due are day strings from the date inputs and optional.
 * The server's rules still decide; this keeps a form from sending what it can see will be refused.
 */
export function validateStep(form: StepForm, source: FlowNodeRead, read: FlowRead): { ok: true; value: StepValue } | { ok: false; problems: StepProblems } {
  const problems: StepProblems = {};
  if (form.title.trim() === '') problems.title = 'Give the step a title.';
  const estimate = parseEstimate(form.estimate);
  if (!estimate.ok) problems.estimate = estimate.message;
  let label: string | null = null;
  if (source.kind === 'decision') {
    const found = labelProblem(form.label, siblingLabels(read, source.id), true);
    if (found !== null) problems.label = LABEL_PROBLEM_COPY[found];
    else label = form.label.trim();
  }
  if (Object.keys(problems).length > 0 || !estimate.ok) return { ok: false, problems };
  return {
    ok: true,
    value: { title: form.title.trim(), kind: form.kind, estimate: estimate.value, start: form.start === '' ? null : form.start, due: form.due === '' ? null : form.due, label },
  };
}

/**
 * CR-1, CR-2, D-W3-9, D-W3-10: a new step is ALWAYS a draft, born in the source's project and under the source's parent, and the
 * `leads_to` from the source to it (filed on the DRAFT's stream with `from`, because the source is published, R42; on the source's
 * own stream when the source is itself a draft). Two events, in order.
 */
export function newStepEvents(make: MakeSubmitted, workspaceId: string, ticketId: string, value: StepValue, source: FlowNodeRead): SubmittedEvent[] {
  const created = make({
    workspaceId,
    entity: { kind: 'ticket', id: ticketId },
    type: 'ticket.created',
    payload: {
      typeId: value.kind === 'decision' ? DECISION_TYPE_ID : TASK_TYPE_ID,
      projectId: source.projectId,
      parentId: source.parentId,
      title: value.title,
      start: 'backlog',
      priority: NEW_STEP_PRIORITY,
      draft: true,
      ...(value.estimate === null ? {} : { estimate: value.estimate }),
      ...(value.start === null ? {} : { startDate: { date: value.start } }),
      ...(value.due === null ? {} : { dueDate: { date: value.due } }),
    },
  });
  const link = linkEventFor(make, workspaceId, { source: { id: source.id, draft: source.draft }, target: { id: ticketId, draft: true } }, 'added', value.label);
  return [created, link];
}

/** The clean-up when the link was refused after the draft committed (D-W3-9): the orphan draft is discarded, not left behind. */
export function discardStepEvent(make: MakeSubmitted, workspaceId: string, ticketId: string): SubmittedEvent {
  return make({ workspaceId, entity: { kind: 'ticket', id: ticketId }, type: 'ticket.discarded', payload: {} });
}

/** What dragging a link between two tickets needs checked before it is sent: not itself, not twice, a Decision's branch named. */
export function addLinkProblem(read: FlowRead, fromId: string, toId: string, label: string | null): string | null {
  const from = read.nodes.find((n) => n.id === fromId);
  const to = read.nodes.find((n) => n.id === toId);
  if (from === undefined || to === undefined) return 'That ticket is no longer in this flow.';
  if (fromId === toId) return 'A ticket cannot lead to itself.';
  if (read.edges.some((e) => e.kind === 'leads_to' && e.from === fromId && e.to === toId)) return `${nodeLabel(from)} already leads to ${nodeLabel(to)}.`;
  const found = labelProblem(label, siblingLabels(read, fromId), from.kind === 'decision');
  return found === null ? null : LABEL_PROBLEM_COPY[found];
}

/**
 * CR-3: the drafts in flow order, every draft after its own unpublished parent. The route does not sort (Drafts R51): a child listed
 * before its unpublished parent fails `draft.parent-unpublished` and rolls the whole batch back. Everything else keeps flow order,
 * so the earliest draft gets the next key.
 */
export function publishOrder(read: FlowRead): string[] {
  const drafts = new Map(read.nodes.filter((n) => n.draft).map((n) => [n.id, n] as const));
  const ordered: string[] = [];
  const placed = new Set<string>();
  const place = (id: string): void => {
    if (placed.has(id)) return;
    placed.add(id);
    const parent = drafts.get(id)?.parentId;
    if (parent !== null && parent !== undefined && drafts.has(parent)) place(parent);
    ordered.push(id);
  };
  const inFlowOrder = read.order.filter((id) => drafts.has(id));
  for (const id of [...inFlowOrder, ...[...drafts.keys()].filter((id) => !inFlowOrder.includes(id))]) place(id);
  return ordered;
}

export type PublishRefusal = { ticketId: string | null; rule: string; reason: string };

/** CR-3: the refusal names the draft. A draft the read does not hold (it changed under the person) is "A draft". */
export function publishRefusalText(read: FlowRead, refusal: PublishRefusal): string {
  const node = refusal.ticketId === null ? undefined : read.nodes.find((n) => n.id === refusal.ticketId);
  const name = node === undefined ? 'A draft' : `"${node.title}"`;
  return `${name} can't be published, so nothing was published. ${refusal.reason}`;
}
