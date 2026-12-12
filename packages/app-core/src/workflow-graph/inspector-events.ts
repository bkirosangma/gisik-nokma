import type { SubmittedEvent } from '@gisik-nokma/domain';
import type { MakeSubmitted } from '../submit.js';
import { linkEventFor, type LinkEnd } from './link-events.js';

export const ESTIMATE_MIN = 1;
export const ESTIMATE_MAX = 365;

/** ES-2: `waitForAll` is `true`, or `null` to clear (absent means off); a field claim, so History and attribution come free. */
export function waitForAllEvent(make: MakeSubmitted, workspaceId: string, ticketId: string, on: boolean): SubmittedEvent {
  return make({ workspaceId, entity: { kind: 'ticket', id: ticketId }, type: 'ticket.field_set', payload: { fieldId: 'waitForAll', value: on ? true : null } });
}

/** ES-5: whole days 1 to 365, or `null` to clear. */
export function reworkEstimateEvent(make: MakeSubmitted, workspaceId: string, ticketId: string, days: number | null): SubmittedEvent {
  return make({ workspaceId, entity: { kind: 'ticket', id: ticketId }, type: 'ticket.field_set', payload: { fieldId: 'reworkEstimate', value: days } });
}

export type EstimateParse = { ok: true; value: number | null } | { ok: false; message: string };

/** What a person typed in an estimate field: blank clears, otherwise a whole number of days from 1 to 365 (ES-1). */
export function parseEstimate(text: string): EstimateParse {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false, message: 'Use a whole number of days.' };
  const value = Number(trimmed);
  if (value < ESTIMATE_MIN || value > ESTIMATE_MAX) return { ok: false, message: `Use a number of days from ${ESTIMATE_MIN} to ${ESTIMATE_MAX}.` };
  return { ok: true, value };
}

export type LinkRef = { source: LinkEnd; target: LinkEnd; label: string | null };

/** LK-4: relabel is ONE batch, `ticket.link_removed` then `ticket.link_added` with the new label. No new event type. */
export function relabelEvents(make: MakeSubmitted, workspaceId: string, link: LinkRef, next: string | null): SubmittedEvent[] {
  return [linkEventFor(make, workspaceId, link, 'removed'), linkEventFor(make, workspaceId, link, 'added', next)];
}

export function removeLinkEvents(make: MakeSubmitted, workspaceId: string, link: LinkRef): SubmittedEvent[] {
  return [linkEventFor(make, workspaceId, link, 'removed')];
}

/** Undo of a remove: the same link added again with its old label. */
export function restoreLinkEvents(make: MakeSubmitted, workspaceId: string, link: LinkRef): SubmittedEvent[] {
  return [linkEventFor(make, workspaceId, link, 'added', link.label)];
}
