// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decisionBlock, ticketBlock, wrapLines } from '../../src/layout/measure.js';
import { orientationFor } from '../../src/layout/orientation.js';
import { diffLayouts } from '../../src/layout/diff.js';
import type { FlowLayout } from '../../src/types.js';

/** 6 px a character: a fixed-width stand-in for the browser's `measureText`. */
const six = (text: string): number => text.length * 6;

describe('measured blocks (spec WG-9)', () => {
  it('29.234 a desktop ticket is 140 x 64 with two title lines and an ellipsis; a phone ticket is 156 wide, takes up to three lines and its height follows them; control: a short title is one line on both', () => {
    const long = 'Prepare the quarterly planning deck for the leadership review next week';
    const desktop = ticketBlock(long, false, six);
    expect(desktop.width).toBe(140);
    expect(desktop.height).toBe(64);
    // 120 px of text (140 less the 20 px side padding) is 20 characters at 6 px
    expect(desktop.lines).toEqual(['Prepare the', 'quarterly planning…']);
    expect(desktop.truncated).toBe(true);
    const phone = ticketBlock(long, true, six);
    expect(phone.width).toBe(156);
    // 136 px is 22 characters; the third line loses its last letter to the ellipsis
    expect(phone.lines).toEqual(['Prepare the quarterly', 'planning deck for the', 'leadership review nex…']);
    // 14 padding + 18 key row + 3 × 16 lines, a literal so a changed BLOCK constant reds it
    expect(phone.height).toBe(80);
    // control
    expect(ticketBlock('Pitch', false, six).lines).toEqual(['Pitch']);
    expect(ticketBlock('Pitch', true, six).lines).toEqual(['Pitch']);
    expect(ticketBlock('Pitch', true, six).height).toBe(64);
  });

  it('29.234 every wrapped line fits its width, a single word wider than the line is cut, and an empty title is one blank line; control: nothing is truncated when it fits', () => {
    const width = 100;
    const { lines } = wrapLines('Supercalifragilisticexpialidocious and more words here', width, six, 3);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(six(line)).toBeLessThanOrEqual(width);
    // 100 px is 16 characters: the long word is cut into two pieces and its rest starts the third line
    expect(lines).toEqual(['Supercalifragili', 'sticexpialidocio', 'us and more…']);
    expect(wrapLines('', width, six, 2).lines).toEqual([]);
    expect(ticketBlock('', false, six).height).toBe(64);
    expect(wrapLines('a b c', width, six, 2)).toEqual({ lines: ['a b c'], truncated: false });
  });

  it('29.234 a Decision grows to hold three question lines and never shrinks below 176 x 108', () => {
    const one = decisionBlock('Go?', six);
    expect(one.width).toBe(176);
    expect(one.height).toBe(108);
    const three = decisionBlock('Does the client approve the revised scope and the new budget for this quarter at all', six);
    // the inner 62% of 176 is 109 px, 18 characters
    expect(three.lines).toEqual(['Does the client', 'approve the', 'revised scope and…']);
    expect(three.width).toBe(176);
    // planner ruling 2026-10-04: T2-Q1. Widest line 'revised scope and…' is 108 px; key row + 3 lines is 66 px;
    // 66 / (1 - 108/176) = 170.8, so the diamond grows to 171 (a literal, so a changed constant or fit reds it)
    expect(three.height).toBe(171);
    // control (the mockup's size holds for two lines): 'Client approves' (90 px) / 'scope?'; 50 / (1 - 90/176) = 102.3 < 108
    const two = decisionBlock('Client approves scope?', six);
    expect(two.lines).toEqual(['Client approves', 'scope?']);
    expect(two.height).toBe(108);
  });
});

describe('orientation and diff', () => {
  it('29.238 the CONTAINER decides: under 40rem is portrait, 40rem and over is landscape; a remPx other than 16 moves the line; control: the device is never read', () => {
    expect(orientationFor(639)).toBe('portrait');
    expect(orientationFor(640)).toBe('landscape');
    expect(orientationFor(700, 18)).toBe('portrait'); // 40rem is 720 px at an 18 px root
    expect(orientationFor(720, 18)).toBe('landscape');
  });

  it('29.238 diffLayouts reports moved, added and removed, and the share that stayed within the tolerance; control: identical layouts are stable at 1 and a disjoint pair is 1 by convention', () => {
    const at = (nodes: [string, number, number][]): FlowLayout => ({ width: 0, height: 0, orientation: 'landscape', edges: [], nodes: nodes.map(([id, x, y]) => ({ id, x, y, width: 1, height: 1 })) });
    const a = at([['a', 0, 0], ['b', 10, 0], ['c', 20, 0], ['d', 30, 0]]);
    const b = at([['a', 0, 0], ['b', 10.5, 0], ['c', 20, 3], ['e', 0, 9]]);
    const diff = diffLayouts(a, b);
    expect(diff.moved.map((m) => m.id)).toEqual(['c']);
    expect(diff.added).toEqual(['e']);
    expect(diff.removed).toEqual(['d']);
    expect(diff.stable).toBeCloseTo(2 / 3);
    // the tolerance is inclusive: exactly 1 px is not a move, 1.01 px is
    const edge = (dx: number): FlowLayout => at([['a', dx, 0]]);
    expect(diffLayouts(at([['a', 0, 0]]), edge(1)).moved).toEqual([]);
    expect(diffLayouts(at([['a', 0, 0]]), edge(1.01)).moved.map((m) => m.id)).toEqual(['a']);
    expect(diffLayouts(a, a).stable).toBe(1);
    expect(diffLayouts(a, at([['z', 0, 0]])).stable).toBe(1);
  });
});
