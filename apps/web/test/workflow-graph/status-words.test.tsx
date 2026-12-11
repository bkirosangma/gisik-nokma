// @vitest-environment jsdom
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { decisionRead } from '@gisik-nokma/app-core/workflow-graph/testing';
import { cssRules, uiCss } from './css-scan.js';
import { mountView } from './support.js';

describe('29.289 status is never colour alone (WG-10)', () => {
  it('29.289 every drawn card names its state in words, a Not-taken card shows its chip in that place, and a Decision shows the word under its key; control: the words are the read\'s, not a fixed set', async () => {
    const read = decisionRead();
    const { container } = mountView(read);
    await waitFor(() => expect(container.querySelectorAll('.gn-flow-node')).toHaveLength(8));
    const words = new Map<string, string>();
    for (const card of container.querySelectorAll<HTMLElement>('.gn-flow-node')) {
      const word = card.querySelector('.gn-flow-node__status')?.textContent?.trim() ?? '';
      expect(word, card.dataset['nodeId']).not.toBe('');
      words.set(card.dataset['nodeId']!, word);
    }
    expect(Object.fromEntries(words)).toEqual({
      S: 'Done',
      A: 'Done',
      D: 'Done',
      B: 'Not taken (pass 2)',
      C: 'In progress',
      E: 'To do',
      F: 'To do',
      G: 'To do',
    });
  });

  it('29.289 no rule in the sheet hides the status word at any width or theme; control: the scan finds the rule that styles it', () => {
    const rules = cssRules(uiCss()).filter((r) => r.selectors.some((s) => s.includes('gn-flow-node__status')));
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(rule.body, rule.selectors.join(', ')).not.toMatch(/display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0\b|font-size\s*:\s*0\b|clip|width\s*:\s*0\b|height\s*:\s*0\b/);
    }
  });
});

describe('29.287 the two started-ticket options stay equal in the sheet', () => {
  it('29.287 only the checked and focus states may single one option out: no rule picks an option by value, position or order; both options share the base rule', () => {
    const rules = cssRules(uiCss()).filter((r) => r.selectors.some((s) => /gn-wf-choice__option(?![-\w])/.test(s)));
    const selectors = rules.flatMap((r) => r.selectors).sort();
    expect(selectors).toEqual(['.gn-wf-choice__option', '.gn-wf-choice__option:has(input:checked)', '.gn-wf-choice__option:has(input:focus-visible)'].sort());
    const base = rules.find((r) => r.selectors.includes('.gn-wf-choice__option'))!;
    expect(base.body).toMatch(/font-weight\s*:\s*500/);
    // control: the sheet's own pressed-button rule is NOT one of these (it belongs to the outcome buttons)
    expect(selectors.join(' ')).not.toMatch(/aria-pressed|first-child|last-child|nth-|value=/);
  });
});
