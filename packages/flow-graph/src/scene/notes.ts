import type { NoteStack } from '../types.js';
import { NOTE_GAP } from '../types.js';
import { BLOCK, wrapLines, type TextMeasure } from '../layout/measure.js';
import type { SceneNoteIn } from './types.js';

/** At most this many note blocks per ticket, then one "+N notes" block (WG-7). */
export const NOTES_SHOWN = 3;
/** The note column is indented under (or beside) its ticket so a dotted trunk can run down its left side. */
export const NOTE_INDENT = 24;

export type NoteBlockPlan = { id: string; lines: string[]; height: number; more: number | null };

/**
 * The blocks one ticket shows. A desktop note title is one line; a phone's wraps to two (WG-9). The "+N" block opens the ticket's
 * Notes, so it is drawn at the same size and carries no title.
 */
export function planNoteBlocks(notes: readonly SceneNoteIn[], phone: boolean, measure: TextMeasure): NoteBlockPlan[] {
  const shown = notes.slice(0, NOTES_SHOWN);
  const plans: NoteBlockPlan[] = shown.map((note) => {
    const { lines } = wrapLines(note.title, BLOCK.noteWidth - 2 * 12 - 14, measure, phone ? 2 : 1);
    const height = lines.length > 1 ? BLOCK.noteHeight + (lines.length - 1) * BLOCK.lineHeight : BLOCK.noteHeight;
    return { id: note.id, lines: lines.length === 0 ? [''] : lines, height, more: null };
  });
  if (notes.length > NOTES_SHOWN) {
    const rest = notes.length - NOTES_SHOWN;
    plans.push({ id: 'more', lines: [`+${rest} notes`], height: BLOCK.noteHeight, more: rest });
  }
  return plans;
}

/** The size of the whole stack, for the layout to reserve. `null` when there are no notes. */
export function noteStackOf(plans: readonly NoteBlockPlan[]): NoteStack | null {
  if (plans.length === 0) return null;
  const heights = plans.reduce((sum, plan) => sum + plan.height, 0) + (plans.length - 1) * NOTE_GAP;
  return { width: NOTE_INDENT + BLOCK.noteWidth, height: heights };
}
