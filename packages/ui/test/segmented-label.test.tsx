import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SegmentedControl } from '../src/components/segmented-control.js';
import { readUiCss, ruleExactly, valueOf } from './helpers/css-rules.js';

/**
 * 27.718 — a segmented item's label is a span of its own. The item is `display: inline-flex`, so a bare text child is an
 * anonymous flex item and `text-overflow: ellipsis` on the item painted nothing (the word was hard-clipped: "Neumorphic sty").
 * The ellipsis is declared on `.gn-segmented__label`, which exists to carry it. The accessible name, `textContent` and the
 * keyboard model are unchanged (the span adds no role and no text).
 */
const OPTIONS = [
  { value: 'hig', label: 'Apple HIG' },
  { value: 'neo', label: 'Neumorphic' },
];

describe('27.718 the segmented label is its own span', () => {
  it('27.718 each tab holds exactly one .gn-segmented__label with the label text, and keeps its name', () => {
    render(<SegmentedControl aria-label="Style" value="neo" onChange={() => undefined} options={OPTIONS} />);
    const tabs = within(screen.getByRole('tablist', { name: 'Style' })).getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    for (const [index, tab] of tabs.entries()) {
      const spans = tab.querySelectorAll('.gn-segmented__label');
      expect(spans, `${OPTIONS[index]!.label}: one label span`).toHaveLength(1);
      expect(spans[0]!.textContent).toBe(OPTIONS[index]!.label);
      expect(tab.childNodes, 'and nothing else: no bare text node left beside it').toHaveLength(1);
      expect(tab.textContent).toBe(OPTIONS[index]!.label);
    }
    // CONTROL: the accessible name still finds the tab by its label.
    expect(screen.getByRole('tab', { name: 'Neumorphic' })).toHaveAttribute('aria-selected', 'true');
  });

  it('27.718 ui.css ellipsises the label span (hidden + ellipsis + min-width 0), never the item', () => {
    const css = readUiCss();
    for (const media of ['(max-width: 22.5rem)', '(width > 22.5rem)']) {
      const label = ruleExactly(css, '.gn-group-toggle .gn-segmented__label', `@media ${media}`);
      expect([valueOf(label, 'overflow'), valueOf(label, 'text-overflow'), valueOf(label, 'min-width')], media).toEqual(['hidden', 'ellipsis', '0']);
      const item = ruleExactly(css, '.gn-group-toggle .gn-segmented__item', `@media ${media}`);
      expect(valueOf(item, 'text-overflow'), `${media}: the item itself carries no ellipsis`).toBeNull();
      expect(valueOf(item, 'min-width'), `${media}: but can shrink`).toBe('0');
    }
  });
});
