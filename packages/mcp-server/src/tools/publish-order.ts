import { HttpError } from '../http-client.js';
import type { Session } from '../session.js';
import { PUBLISH_DRAFTS_PATH, parseWire, publishRefusalSchema, publishReplySchema } from './flow-seams.js';
import type { Preview } from './preview.js';
import { postJson } from './submit.js';

export type PublishDraft = { id: string; title: string; parentId: string | null };

/** The publish route's limit (Drafts T5b `MAX_PUBLISH_SET`, ≤ 200 ids). A larger flow is refused up front, never split: the publish is all or nothing (planner ruling P4). */
export const MAX_PUBLISH_SET = 200;
export const tooManyDraftsSentence = (n: number): string =>
  `This flow has ${n} drafts; publish_flow publishes at most ${MAX_PUBLISH_SET} at once (it never splits a publish). Publish it in parts from the app.`;

/**
 * The order the drafts are published in: the flow's own order (FL-3), except that a draft parent that is in the list
 * goes ahead of its children, because the route does not sort (Drafts R51: a child listed before its unpublished
 * parent fails `draft.parent-unpublished` and rolls everything back). A parent that is NOT in the list is left to the
 * server, which refuses in its own words naming the draft. Stable; the guard stops a cycle.
 */
export function publishOrder(drafts: readonly PublishDraft[]): PublishDraft[] {
  const byId = new Map(drafts.map((d) => [d.id, d]));
  const placed = new Set<string>();
  const out: PublishDraft[] = [];
  const visit = (d: PublishDraft, trail: Set<string>): void => {
    if (placed.has(d.id) || trail.has(d.id)) return;
    trail.add(d.id);
    const parent = d.parentId === null ? undefined : byId.get(d.parentId);
    if (parent !== undefined) visit(parent, trail);
    placed.add(d.id);
    out.push(d);
  };
  for (const d of drafts) visit(d, new Set());
  return out;
}

/** The house preview (`preview.ts:1-9`), hand built because the confirmation here is a boolean, and with no keys (Decision 3). */
export function publishPreview(drafts: readonly PublishDraft[]): Preview & { drafts: Array<{ position: number; id: string; title: string; parentTitle: string | null }> } {
  const titles = new Map(drafts.map((d) => [d.id, d.title]));
  const n = drafts.length;
  return {
    preview: true,
    wouldChange:
      `Publishes ${n} draft${n === 1 ? '' : 's'} in this order: ${drafts.map((d, i) => `${i + 1}. "${d.title}"`).join(', ')}. ` +
      'Each takes the next ticket key of its project when the publish commits, and keys are counted and never reused. ' +
      'All or nothing: if any draft is refused, none is published. A published ticket cannot be made a draft again; it is deleted like any other ticket.',
    counts: { drafts: n },
    nothingChanged: true,
    confirm: 'pass confirm: true to publish',
    drafts: drafts.map((d, i) => ({ position: i + 1, id: d.id, title: d.title, parentTitle: d.parentId === null ? null : (titles.get(d.parentId) ?? null) })),
  };
}

/** One request to the all-or-nothing route. A 409 is the product explaining itself: the rule, the reason, and WHICH draft. */
export async function publishAll(session: Session, workspaceId: string, drafts: readonly PublishDraft[]) {
  const titles = new Map(drafts.map((d) => [d.id, d.title]));
  let reply: unknown;
  try {
    // Drafts T5b decision 8: the route records the BODY's origin (default web), not the bearer's kind.
    reply = await postJson(session, PUBLISH_DRAFTS_PATH(workspaceId), { ticketIds: drafts.map((d) => d.id), origin: 'mcp' });
  } catch (error) {
    if (error instanceof HttpError && error.status === 409) {
      const refusal = publishRefusalSchema.safeParse(error.body);
      if (refusal.success) {
        const { ticketId, cause } = refusal.data;
        throw new Error(`refused by ${cause.rule}: ${cause.reason.replace(/\.$/, '')} (draft "${titles.get(ticketId) ?? ticketId}", nothing was published).`);
      }
      throw new Error(`gisik-nokma answered 409: ${JSON.stringify(error.body)}`);
    }
    if (error instanceof HttpError && error.status === 404) throw new Error('ticket not found or not visible to you (nothing was published).');
    throw error;
  }
  const parsed = parseWire(publishReplySchema, reply, 'publish');
  const asked = new Set(drafts.map((d) => d.id));
  if (parsed.results.length !== asked.size || parsed.results.some((r) => !asked.has(r.ticketId))) {
    throw new Error('gisik-nokma published a different set of drafts than the ones asked for. Check get_flow before trying again.');
  }
  return { published: parsed.results.map((r) => ({ ticketId: r.ticketId, key: r.key, title: titles.get(r.ticketId) ?? null })), count: parsed.results.length };
}
