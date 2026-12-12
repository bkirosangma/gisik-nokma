import { describe, expect, it } from 'vitest';
import { readUiCss, ruleExactly, valueOf } from './helpers/css-rules.js';

const CSS = readUiCss();

describe('the Workflow graph stage CSS', () => {
  it('29.251 an unchosen Decision edge is the declared muted line plus a dash, never opacity alone; control: the Blocks link is muted and dashed too', () => {
    const unchosen = ruleExactly(CSS, '.gn-flow-edge--unchosen');
    expect(valueOf(unchosen, 'stroke')).toBe('var(--gn-flow-edge-muted)');
    expect(valueOf(unchosen, 'stroke-dasharray')).not.toBeNull();
    expect(valueOf(unchosen, 'opacity')).toBeNull();
    const blocks = ruleExactly(CSS, '.gn-flow-edge--blocks');
    expect(valueOf(blocks, 'stroke')).toBe('var(--gn-flow-edge-muted)');
    expect(valueOf(blocks, 'opacity')).toBeNull();
    // no stage edge rule fades a line with opacity (a faded flowEdge is below the 3:1 the pair guarantees)
    expect(CSS).not.toMatch(/\.gn-flow-edge[^{]*\{[^}]*opacity/);
  });

  it('29.253 the "+" handle has a 44px hit area at 1:1 (a ::before pad around the 22px disc)', () => {
    const pad = ruleExactly(CSS, '.gn-flow__add::before');
    expect(valueOf(pad, 'inset')).toBe('-11px');
  });

  it('29.262 the zoom buttons and the list rows are 44px touch targets (2.75rem)', () => {
    const zoom = ruleExactly(CSS, '.gn-wf-zoom__button');
    expect(valueOf(zoom, 'width')).toBe('2.75rem');
    expect(valueOf(zoom, 'height')).toBe('2.75rem');
    expect(valueOf(ruleExactly(CSS, '.gn-wf-list__row'), 'min-height')).toBe('2.75rem');
  });
});
