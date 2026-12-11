import { describe, expect, it } from 'vitest';
import { parseRules, readUiCss, ruleExactly, valueOf } from './helpers/css-rules.js';

/**
 * Case 29.479: the ticket sheet's Timeline shell has a DEFINITE height. CI run 48874000175 (29.325 phone): the Graph tab's column
 * has no height of its own, the built CSS turns the panel's `flex: 1 1 0` into `flex:1 1` (a `0%` basis, which an indefinite
 * container resolves to `content`), and the panel grew to its whole canvas (9,890 px). Layout is not measurable in jsdom, so this reads
 * the rule that bounds the shell; the real-browser numbers are in the case line (harness at 390 x 844 and 1240 x 900, measured before and after).
 */
const CSS = readUiCss();
const SHELL = '.gn-ticket-sheet__graph .gn-tlg';

describe('29.479 the sheet Timeline shell is bounded', () => {
  it('29.479 the shell has a definite clamp() height, is not flexed by its column, and the panel stays the flexing scroller under it', () => {
    const body = ruleExactly(CSS, SHELL);
    const height = valueOf(body, 'height');
    expect(height).toMatch(/^clamp\(\s*[\d.]+rem\s*,\s*[\d.]+vh\s*,\s*[\d.]+rem\s*\)$/);
    expect(valueOf(body, 'flex')).toBe('0 0 auto');
    // the panel is still the one that takes what is left under the toolbar (29.325), with a floor
    expect(valueOf(ruleExactly(CSS, '.gn-tlg-panel'), 'flex')).toMatch(/^1 1 0(px|%)?$/);
    // the floor of the shell leaves room for the panel's own floor (320 px) plus toolbar, legend and tray head
    expect(Number(/^clamp\(\s*([\d.]+)rem/.exec(height ?? '')?.[1])).toBeGreaterThanOrEqual(30);
  });

  it('29.479 control: without the rule (or with height:100%/auto) the reader sees an unbounded shell; the Home shell keeps its own bound', () => {
    const without = CSS.replace(/\.gn-ticket-sheet__graph \.gn-tlg \{[^}]*\}/, '');
    expect(parseRules(without).some((r) => r.selectors.includes(SHELL))).toBe(false);
    expect(parseRules(CSS).some((r) => r.selectors.includes(SHELL))).toBe(true);
    const planted = CSS.replace(/(\.gn-ticket-sheet__graph \.gn-tlg \{[^}]*)height: clamp\([^)]*\)/, '$1height: 100%');
    expect(valueOf(ruleExactly(planted, SHELL), 'height')).toBe('100%');
    expect(valueOf(ruleExactly(planted, SHELL), 'height')).not.toMatch(/^clamp\(/);
    // the base rule is the unbounded one this overrides, and Home's shell is a definite height of its own (apps/web globals.css)
    expect(valueOf(ruleExactly(CSS, '.gn-tlg'), 'height')).toBe('100%');
  });
});
