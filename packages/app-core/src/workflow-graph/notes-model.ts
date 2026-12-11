import type { FlowRead } from '@gisik-nokma/domain';
import { nodeLabel } from './flow-sentences.js';

/**
 * Note blocks (WG-6, WG-7). A note takes no part in the flow, so nothing here touches the order, the counts of tickets or the
 * layout; this is the remembered switch, and what the inspector says about a note a person selected.
 */

/** The browser-local key of the Show notes switch (D-W3-12). */
export const SHOW_NOTES_KEY = 'gn.flow.notes';

/** WG-6: Show notes is ON by default and stays on unless the person turned it off; anything else stored is a stale value. */
export function parseShowNotes(raw: string | null): boolean {
  return raw !== 'off';
}

export function showNotesValue(on: boolean): 'on' | 'off' {
  return on ? 'on' : 'off';
}

export const SHOW_NOTES_LABEL = 'Show notes';
export const OPEN_NOTE_LABEL = 'Open note';
export const NOTE_ATTACHED_HEADING = 'Attached to';

export type NoteTicketRef = { id: string; label: string; title: string };

/** A selected note: its title and every ticket of THIS flow it is attached to (a note on two tickets is one note). */
export type NoteInspector = { id: string; title: string; tickets: NoteTicketRef[] };

/**
 * `null` when the note is no longer in the read (it was detached, or the viewer lost sight of it): the view then falls back to the
 * ticket's inspector. The read carries the title only; there is no excerpt to show (D-W3-36).
 */
export function noteInspectorOf(read: FlowRead, noteId: string): NoteInspector | null {
  const tickets: NoteTicketRef[] = [];
  let title: string | null = null;
  for (const node of read.nodes) {
    const note = node.notes.find((n) => n.id === noteId);
    if (note === undefined) continue;
    title ??= note.title;
    tickets.push({ id: node.id, label: nodeLabel(node), title: node.title });
  }
  return title === null ? null : { id: noteId, title, tickets };
}
