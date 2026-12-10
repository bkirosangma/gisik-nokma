import type { LayoutNode } from '../types.js';

/** Width in px of one line of text at the block's title font. The browser passes a canvas `measureText`; tests pass a fixed width. */
export type TextMeasure = (text: string) => number;

export const BLOCK = {
  /** Spec §9.3 / the mockup: a ticket is 140 × 64 on a desktop; a phone block is 156 wide and grows (WG-9). */
  desktopWidth: 140,
  phoneWidth: 156,
  minHeight: 64,
  decisionWidth: 176,
  decisionMinHeight: 108,
  noteWidth: 140,
  noteHeight: 40,
  /** top and bottom padding, the key row, one title line. */
  padding: 14,
  headRow: 18,
  lineHeight: 16,
  /** A card's side padding, both sides. */
  sidePadding: 20,
} as const;

/**
 * Greedy word wrap to at most `maxLines` lines of `maxWidth` px. A word wider than a line is cut by characters. The last line
 * ends in an ellipsis when text was left over; `full` says whether any was.
 */
export function wrapLines(text: string, maxWidth: number, measure: TextMeasure, maxLines: number): { lines: string[]; truncated: boolean } {
  const words = text.trim().split(/\s+/).filter((w) => w !== '');
  const lines: string[] = [];
  let current = '';
  let index = 0;
  const pushWord = (word: string): string => {
    if (measure(word) <= maxWidth) return word;
    let cut = word;
    while (cut.length > 1 && measure(cut) > maxWidth) cut = cut.slice(0, -1);
    return cut;
  };
  while (index < words.length && lines.length < maxLines) {
    const word = words[index]!;
    const candidate = current === '' ? word : `${current} ${word}`;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
      index += 1;
      continue;
    }
    if (current === '') {
      const cut = pushWord(word);
      lines.push(cut);
      words[index] = word.slice(cut.length);
      if (words[index] === '') index += 1;
      continue;
    }
    lines.push(current);
    current = '';
  }
  if (current !== '' && lines.length < maxLines) lines.push(current);
  const truncated = index < words.length;
  if (truncated && lines.length > 0) {
    let last = lines[lines.length - 1]!;
    while (last.length > 0 && measure(`${last}…`) > maxWidth) last = last.slice(0, -1).trimEnd();
    lines[lines.length - 1] = `${last}…`;
  }
  return { lines, truncated };
}

export type TicketBlock = { width: number; height: number; lines: string[]; truncated: boolean };

/** A ticket block. Desktop: 140 wide, 64 high, two title lines. Phone: 156 wide, up to three lines, and the height follows the content. */
export function ticketBlock(title: string, phone: boolean, measure: TextMeasure): TicketBlock {
  const width = phone ? BLOCK.phoneWidth : BLOCK.desktopWidth;
  const maxLines = phone ? 3 : 2;
  const { lines, truncated } = wrapLines(title, width - BLOCK.sidePadding, measure, maxLines);
  const height = Math.max(BLOCK.minHeight, BLOCK.padding + BLOCK.headRow + Math.max(1, lines.length) * BLOCK.lineHeight);
  return { width, height, lines, truncated };
}

/**
 * A Decision diamond. Its question wraps in the inner 62% of the width, in at most three lines. The text box (the widest line by
 * the key row plus the lines) must fit INSIDE the rhombus: a box `w` wide is centred where the diamond is `h * (1 - w / width)`
 * high, so the diamond is that tall or 108, whichever is more. The mockup's one- and two-line questions stay 176 x 108 (spec
 * §9.3); three lines grow it (WG-9). (planner ruling 2026-10-04: T2-Q1)
 */
export function decisionBlock(question: string, measure: TextMeasure): TicketBlock {
  const width = BLOCK.decisionWidth;
  const { lines, truncated } = wrapLines(question, Math.floor(width * 0.62), measure, 3);
  // planner ruling 2026-10-04: T2-Q1 — the rhombus fit of the actual text box (spec :655 "the diamond grows to hold three lines")
  const textWidth = lines.reduce((w, line) => Math.max(w, measure(line)), 0);
  const textHeight = BLOCK.headRow + Math.max(1, lines.length) * BLOCK.lineHeight;
  const height = Math.max(BLOCK.decisionMinHeight, Math.ceil(textHeight / (1 - textWidth / width)));
  return { width, height, lines, truncated };
}

export function layoutNode(id: string, shape: LayoutNode['shape'], block: Pick<TicketBlock, 'width' | 'height'>): LayoutNode {
  return { id, shape, width: block.width, height: block.height };
}
