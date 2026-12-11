import { describe, expect, it } from 'vitest';
import { ZOOM, anchorScroll, clampPpd, keyAndPin, LONG_BAR_PX, PPD_MAX, PPD_MIN } from '../../src/timeline-graph/geometry.js';

describe('29.314 zoom', () => {
  it('29.314 presets are inside 4..96 and the anchor drifts <= 0.5 px for every pair', () => {
    expect(Object.values(ZOOM)).toEqual([56, 24, 8]);
    expect([clampPpd(1), clampPpd(500)]).toEqual([PPD_MIN, PPD_MAX]);
    for (const a of Object.values(ZOOM)) for (const b of Object.values(ZOOM)) {
      for (const [scroll, anchor] of [[0, 300], [1234, 711], [98765, 40]] as const) {
        const dayAtAnchor = (scroll + anchor) / a;
        const next = anchorScroll(scroll, anchor, a, b);
        expect(Math.abs((next + anchor) / b - dayAtAnchor) * b).toBeLessThanOrEqual(0.5);
      }
    }
  });
});
describe('29.318 key and pin placement', () => {
  it('29.318 pin inside the end on a wide bar; after the key (+14 to labelPx) on a short one; 150 is long, 149 is not', () => {
    expect(keyAndPin(120, true)).toEqual({ keyOutside: false, pinAt: 'inside', labelPx: 0 });
    expect(keyAndPin(40, true)).toEqual({ keyOutside: true, pinAt: 'after-key', labelPx: 78 });
    expect(keyAndPin(40, false)).toEqual({ keyOutside: true, pinAt: null, labelPx: 64 });
    expect(keyAndPin(64, false).keyOutside).toBe(false); // control: the boundary
    expect([keyAndPin(81, true).pinAt, keyAndPin(82, true).pinAt]).toEqual(['after-key', 'inside']); // the pin's own boundary (82)
    expect(LONG_BAR_PX).toBe(150);
  });
});
