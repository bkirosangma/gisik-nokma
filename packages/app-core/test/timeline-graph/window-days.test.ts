import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/timeline-graph/days.js';
import { windowDays } from '../../src/timeline-graph/geometry.js';

describe('29.343 windowDays: the IST days a view covers', () => {
  it('29.343 x 2400..3840 at 24 px/day from 2026-09-28 is 2027-01-06 (day 100) to 2027-03-06 (day 159, the last VISIBLE day: x1 is the exclusive edge where day 160 begins)', () => {
    const view = { x0: 2400, x1: 3840, y0: 0, y1: 500 };
    const w = windowDays(view, 24, '2026-09-28', 'landscape');
    expect(w).toEqual({ from: addDays('2026-09-28', 100), to: addDays('2026-09-28', 159) });
    // LITERALS too: an off-by-one in both the code and an addDays-derived expectation cannot pass together
    expect(w.from).toBe('2027-01-06');
    expect(w.to).toBe('2027-03-06');
  });
  it('29.343 an edge that falls mid-day includes that day on both sides; a view before the origin starts at the origin', () => {
    expect(windowDays({ x0: 2412, x1: 3852, y0: 0, y1: 1 }, 24, '2026-09-28', 'landscape')).toEqual({ from: '2027-01-06', to: '2027-03-07' });
    expect(windowDays({ x0: -300, x1: 100, y0: 0, y1: 1 }, 24, '2026-09-28', 'landscape').from).toBe('2026-09-28');
  });
  it('29.343 on a phone time runs down: y is read, less the lane headings\' padding', () => {
    const v = { x0: 0, x1: 500, y0: 2434, y1: 3874 };
    expect(windowDays(v, 24, '2026-09-28', 'portrait', 34)).toEqual({ from: '2027-01-06', to: '2027-03-06' });
    expect(windowDays(v, 24, '2026-09-28', 'portrait')).not.toEqual({ from: '2027-01-06', to: '2027-03-06' });
  });
});
