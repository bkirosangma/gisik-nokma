import type { SubmittedEvent } from '@gisik-nokma/domain';
import type { MakeSubmitted } from '../submit.js';

export type LinkEnd = { id: string; draft: boolean };
export const LABEL_MAX = 60;

/**
 * The event that adds or removes ONE `leads_to` link, on the stream the Drafts spec says it lives on (R42):
 * - a link whose TARGET is a draft and whose source is a published ticket S is filed on the DRAFT's stream, `targetId` the draft
 *   and `from` S ("S leads to the draft"); a plain event on S's stream naming a draft is refused `draft.link-form`;
 * - every other link (published to published, or a draft as the source) is filed as spec A defines it, on the SOURCE's stream.
 * The label rides only on an add (`ticket.link_removed` is `{kind, targetId}`, LK-2); `from` rides on both.
 */
export function linkEventFor(
  make: MakeSubmitted,
  workspaceId: string,
  ends: { source: LinkEnd; target: LinkEnd },
  action: 'added' | 'removed',
  label: string | null = null,
): SubmittedEvent {
  const { source, target } = ends;
  const draftSide = target.draft && !source.draft;
  const payload: Record<string, unknown> = { kind: 'leads_to', targetId: target.id };
  if (draftSide) payload['from'] = source.id;
  if (action === 'added' && label !== null) payload['label'] = label.trim();
  return make({
    workspaceId,
    entity: { kind: 'ticket', id: draftSide ? target.id : source.id },
    type: action === 'added' ? 'ticket.link_added' : 'ticket.link_removed',
    payload,
  });
}

export type LabelProblem = 'blank' | 'too-long' | 'duplicate';

export const LABEL_PROBLEM_COPY: Record<LabelProblem, string> = {
  blank: 'Give this branch a name, such as Yes or No.',
  'too-long': `Use ${LABEL_MAX} characters or fewer.`,
  duplicate: 'Another branch of this decision already has that name.',
};

const fold = (text: string): string => text.trim().toLocaleLowerCase('en');

/**
 * LK-3.3, checked before the event is sent (the server's `link.label-required` and `link.label-duplicate` still decide): a Decision's
 * outgoing label is required, 1 to 60 characters once trimmed, and unique among its other outgoing labels after trim and case
 * folding. `others` are the labels of the Decision's OTHER outgoing links. An ordinary ticket's label is optional: `null` is fine.
 */
export function labelProblem(label: string | null, others: readonly (string | null)[], decision: boolean): LabelProblem | null {
  const text = label === null ? '' : label.trim();
  if (text === '') return decision ? 'blank' : null;
  if ([...text].length > LABEL_MAX) return 'too-long';
  if (decision && others.some((other) => other !== null && fold(other) === fold(text))) return 'duplicate';
  return null;
}
