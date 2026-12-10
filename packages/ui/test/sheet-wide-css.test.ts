import { describe, expect, it } from 'vitest';
import { parseRules, readUiCss, ruleExactly, valueOf } from './helpers/css-rules.js';

const CSS = readUiCss();
const order = (selector: string, atRule: string | null = null): number =>
  parseRules(CSS).findIndex((r) => r.atRule === atRule && r.selectors.length === 1 && r.selectors[0] === selector);

describe('29.255 the wide sheet CSS', () => {
  it('29.255 .gn-sheet--wide is min(1240px, 94vw), after .gn-sheet and before .gn-sheet--full and the 64rem arm; control: the base sheet is unchanged', () => {
    expect(valueOf(ruleExactly(CSS, '.gn-sheet--wide'), 'width')).toBe('min(1240px, 94vw)');
    expect(valueOf(ruleExactly(CSS, '.gn-sheet'), 'width')).toBe('min(40rem, 94vw)');
    const wide = order('.gn-sheet--wide');
    expect(wide).toBeGreaterThan(order('.gn-sheet'));
    expect(wide).toBeLessThan(order('.gn-sheet--full'));
    const tablet = parseRules(CSS).findIndex((r) => r.atRule === '@media (max-width: 64rem)' && r.selectors[0] === '.gn-sheet');
    expect(tablet).toBeGreaterThan(wide);
  });

  it('29.255 full screen on the Graph tab drops the 53.75rem cap; control: without wide the cap stays', () => {
    expect(valueOf(ruleExactly(CSS, '.gn-sheet__body--full'), 'max-width')).toBe('53.75rem');
    expect(valueOf(ruleExactly(CSS, '.gn-sheet__body--wide.gn-sheet__body--full'), 'max-width')).toBe('none');
    expect(order('.gn-sheet__body--wide.gn-sheet__body--full')).toBeGreaterThan(order('.gn-sheet__body--full'));
  });

  it("29.255 opening the Graph tab widens with the sheet's own slide timing; leaving it narrows at once; reduced motion is instant", () => {
    const slide = valueOf(ruleExactly(CSS, '.gn-sheet'), 'animation');
    expect(slide).toBe('gnSlide 260ms cubic-bezier(0.32, 0.72, 0, 1)');
    expect(valueOf(ruleExactly(CSS, '.gn-sheet--wide'), 'transition')).toBe(`width ${slide!.replace(/^gnSlide /, '')}`);
    expect(valueOf(ruleExactly(CSS, '.gn-sheet'), 'transition')).toBeNull();
    expect(valueOf(ruleExactly(CSS, '.gn-sheet--wide', '@media (prefers-reduced-motion: reduce)'), 'transition')).toBe('none');
  });
});
