// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { layoutFlow } from '../../src/layout/layout.js';
import { FlowStage } from '../../src/render/stage.js';
import { buildScene, layoutInputOf } from '../../src/scene/build-scene.js';
import { inProcessEngine, labelSize } from '../engine/inprocess.js';
import { mockupScene } from '../scene/fixture.js';

const ctx = { measure: (text: string) => text.length * 6, labelSize };
const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

describe('the stage draws note blocks (spec WG-7)', () => {
  it('29.270 a block per note with its title, a "+2 notes" block, and one dotted line per connector with no arrowhead; control: a flow edge keeps its arrowhead', async () => {
    const input = mockupScene('landscape', {
      '141': { notes: [{ id: 'n1', title: 'Pitch brief' }, { id: 'n2', title: 'Client call' }] },
      '147': { notes: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: `Note ${id}` })) },
    });
    const scene = buildScene(input, await layoutFlow(inProcessEngine(), layoutInputOf(input, ctx), ctx), ctx);
    const host = document.createElement('div');
    document.body.append(host);
    hosts.push(host);
    new FlowStage(host, { reducedMotion: () => false, schedule: () => undefined }).setScene(scene);

    const blocks = [...host.querySelectorAll<HTMLElement>('.gn-flow-note')];
    // by hand: 141's two notes, then 147's first three and its "+2 notes" (a count read off the scene would pass with no notes at all)
    expect(blocks).toHaveLength(6);
    expect(blocks.map((b) => b.querySelector('.gn-flow-note__title')!.textContent)).toEqual(['Pitch brief', 'Client call', 'Note a', 'Note b', 'Note c', '+2 notes']);
    const more = blocks.find((b) => b.dataset['more'] === 'true')!;
    expect(more.querySelector('.gn-flow-note__title')!.textContent).toBe('+2 notes');
    expect(more.dataset['ticketId']).toBe('147');

    const lines = [...host.querySelectorAll('.gn-flow-note-line')];
    // a stem per ticket and a stub per block: (1 + 2) + (1 + 4)
    expect(lines).toHaveLength(8);
    for (const line of lines) {
      expect(line.tagName.toLowerCase()).toBe('polyline');
      expect(line.hasAttribute('marker-end')).toBe(false);
      expect(line.hasAttribute('marker-start')).toBe(false);
    }
    // control: a flow edge keeps its arrowhead
    expect(host.querySelector('path[data-edge-id="140>141"]')!.getAttribute('marker-end')).toMatch(/^url\(#gn-flow-arrow-\d+\)$/);
  });
});
