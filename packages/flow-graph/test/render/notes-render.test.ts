// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { layoutFlow } from '../../src/layout/layout.js';
import { pickAt } from '../../src/render/pick.js';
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

  it('29.270 a note block is hit across 44 screen px: at zoom 0.5 on a phone-sized scene a point 10 world px under the last block still picks it, the nearest block wins in the 8 px gap, and a card is not stolen; control: at zoom 1 the same point is a miss', async () => {
    const input = { ...mockupScene('landscape', { '141': { notes: [{ id: 'n1', title: 'One' }, { id: 'n2', title: 'Two' }] } }), phone: true };
    const scene = buildScene(input, await layoutFlow(inProcessEngine(), layoutInputOf(input, ctx), ctx), ctx);
    const [a, b] = scene.notes;
    const under = { x: b!.rect.x + 20, y: b!.rect.y + b!.rect.height + 10 };
    expect(pickAt(scene, under, null, 0.5)).toMatchObject({ kind: 'note', id: 'n2' });
    expect(pickAt(scene, under, null, 1)).toBeNull();
    // the gap between the two blocks: 3 px under n1 and 5 px over n2 is n1's, the other way n2's (nearest wins)
    const gapY = a!.rect.y + a!.rect.height;
    expect(b!.rect.y - gapY).toBe(8);
    expect(pickAt(scene, { x: a!.rect.x + 20, y: gapY + 3 }, null, 0.5)).toMatchObject({ id: 'n1' });
    expect(pickAt(scene, { x: a!.rect.x + 20, y: gapY + 5 }, null, 0.5)).toMatchObject({ id: 'n2' });
    // a card inside the slop of a block keeps its own pick
    const card = scene.nodes.find((n) => n.node.id === '141')!.rect;
    expect(pickAt(scene, { x: card.x + 5, y: card.y + card.height - 1 }, null, 0.5)).toEqual({ kind: 'node', id: '141' });
  });

  it('29.270 a note block is keyboard reachable: a tab stop named by its title; Enter or Space picks it and the viewport\'s Enter (the selected ticket) does not fire; control: another key picks nothing', async () => {
    const input = mockupScene('landscape', { '147': { notes: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: `Note ${id}` })) } });
    const scene = buildScene(input, await layoutFlow(inProcessEngine(), layoutInputOf(input, ctx), ctx), ctx);
    const host = document.createElement('div');
    document.body.append(host);
    hosts.push(host);
    const stage = new FlowStage(host, { reducedMotion: () => false, schedule: () => undefined });
    const picks: unknown[] = [];
    const opened: string[] = [];
    stage.on({ onPick: (p) => void picks.push(p), onOpen: (id) => void opened.push(id) });
    stage.setScene(scene);
    stage.setSelected('147');
    const blocks = [...host.querySelectorAll<HTMLElement>('.gn-flow-note')];
    const first = blocks[0]!;
    expect(first.tabIndex).toBe(0);
    expect(first.getAttribute('role')).toBe('button');
    expect(first.getAttribute('aria-label')).toBe('Note a');
    const key = (el: HTMLElement, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    key(first, 'x');
    expect(picks).toEqual([]);
    key(first, 'Enter');
    key(first, ' ');
    expect(picks).toEqual([
      { kind: 'note', id: 'a', ticketId: '147', more: null },
      { kind: 'note', id: 'a', ticketId: '147', more: null },
    ]);
    expect(opened).toEqual([]);
    key(blocks.at(-1)!, 'Enter');
    expect(picks.at(-1)).toEqual({ kind: 'note', id: 'more', ticketId: '147', more: 2 });
  });
});
