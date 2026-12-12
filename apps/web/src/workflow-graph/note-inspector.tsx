'use client';

import { NOTE_ATTACHED_HEADING, noteInspectorOf, OPEN_NOTE_LABEL } from '@gisik-nokma/app-core/workflow-graph';
import type { FlowRead } from '@gisik-nokma/domain';
import { Button } from '@gisik-nokma/ui';

/**
 * What a person selected among the note blocks: one note. The "+N notes" block is never a focus: it opens the ticket's Notes
 * (planner ruling 2026-10-04: T10-Q1, spec WG-7).
 */
export type NoteFocus = { kind: 'note'; id: string };

/** Whether the read still holds what the focus names; the view falls back to the ticket's inspector when it does not. */
export function noteFocusHolds(read: FlowRead, focus: NoteFocus): boolean {
  return noteInspectorOf(read, focus.id) !== null;
}

export type NoteInspectorProps = {
  read: FlowRead;
  focus: NoteFocus;
  placement: 'side' | 'card';
  onSelectTicket: (id: string) => void;
  onOpenNote: (id: string) => void;
};

/**
 * WG-7: selecting a note block shows its title, the tickets it is attached to and Open note. The read carries a note's title only
 * (no excerpt), so the title is all there is to show (D-W3-36). "+N notes" is not shown here: it opens the ticket's Notes (planner
 * ruling 2026-10-04: T10-Q1).
 */
export function NoteInspector({ read, focus, placement, onSelectTicket, onOpenNote }: NoteInspectorProps) {
  const note = noteInspectorOf(read, focus.id);
  if (note === null) return null;
  return (
    <aside className="gn-wf-inspector" data-placement={placement} aria-label="Selected note">
      <header className="gn-wf-inspector__head">
        <p className="gn-wf-inspector__key">
          <span>Note</span>
        </p>
        <h3 className="gn-wf-inspector__title">{note.title}</h3>
      </header>
      <section className="gn-wf-inspector__section">
        <h4 className="gn-wf-inspector__heading">{NOTE_ATTACHED_HEADING}</h4>
        <ul className="gn-wf-inspector__links">
          {note.tickets.map((ticket) => (
            <li key={ticket.id}>
              <button type="button" className="gn-wf-inspector__link" onClick={() => onSelectTicket(ticket.id)}>
                {ticket.label} {ticket.title}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <Button className="gn-wf-inspector__open" variant="primary" onClick={() => onOpenNote(note.id)}>
        {OPEN_NOTE_LABEL}
      </Button>
    </aside>
  );
}
