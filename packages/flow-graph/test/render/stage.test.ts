import { afterEach, describe, expect, it, vi } from 'vitest';
import { layoutFlow } from '../../src/layout/layout.js';
import { fitCamera, centreCamera, ZOOM } from '../../src/render/fit.js';
import { handleRect, pickAt } from '../../src/render/pick.js';
import { FlowStage, type FlowCamera } from '../../src/render/stage.js';
import { buildScene, layoutInputOf } from '../../src/scene/build-scene.js';
import type { Scene } from '../../src/scene/types.js';
import { inProcessEngine, labelSize } from '../engine/inprocess.js';
import { mockupScene } from '../scene/fixture.js';

const ctx = { measure: (text: string) => text.length * 6, labelSize };
async function sceneOf(overrides: Parameters<typeof mockupScene>[1] = {}): Promise<Scene> {
  const input = mockupScene('landscape', overrides);
  return buildScene(input, await layoutFlow(inProcessEngine(), layoutInputOf(input, ctx), ctx), ctx);
}

/** A camera at the identity: screen px = world px. */
function fakeCamera(): FlowCamera & { calls: unknown[] } {
  const calls: unknown[] = [];
  return { calls, toWorld: (p) => p, getCamera: () => ({ x: 0, y: 0, zoom: 1 }), camera: (t, o) => void calls.push([t, o]) };
}

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});
function mount(options: ConstructorParameters<typeof FlowStage>[1] = { reducedMotion: () => false, schedule: () => undefined }) {
  const host = document.createElement('div');
  document.body.append(host);
  hosts.push(host);
  return { host, stage: new FlowStage(host, options) };
}
/** jsdom has no PointerEvent; the stage reads clientX, clientY, buttons and timeStamp, which a MouseEvent carries (and pointerId, only for the optional setPointerCapture). */
const stamp = (type: string, x: number, y: number, t: number) =>
  Object.defineProperty(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }), 'timeStamp', { value: t });

describe('the stage draws a scene', () => {
  it('29.251 one box per node with the status word, key and wrapped title; one path per flow edge; pills; labels; the viewport is a labelled image; control: a draft shows "Draft" in place of a key', async () => {
    const scene = await sceneOf({ '142': { draft: true, key: null } });
    const { stage, host } = mount();
    stage.setLabel('Flow of 13 tickets');
    stage.setScene(scene);
    expect(host.querySelector('.gn-flow')!.getAttribute('role')).toBe('img');
    expect(host.querySelector('.gn-flow')!.getAttribute('aria-label')).toBe('Flow of 13 tickets');
    expect(host.querySelectorAll('.gn-flow-node')).toHaveLength(13);
    const card = host.querySelector('[data-node-id="141"]')!;
    expect(card.querySelector('.gn-flow-node__status')!.textContent).toBe('Done');
    expect(card.querySelector('.gn-flow-node__key')!.textContent).toBe('GN-141');
    expect(card.querySelector('.gn-flow-node__title')!.textContent).toBe('Draft the pitch');
    // wrapped: at 6 px a character and 120 px of line, "Collect the references" (22 chars, 132 px) is two lines
    expect([...host.querySelectorAll('[data-node-id="143"] .gn-flow-node__line')].map((l) => l.textContent)).toEqual(['Collect the', 'references']);
    expect(host.querySelector('[data-node-id="142"] .gn-flow-node__key')!.textContent).toBe('Draft');
    expect(host.querySelector('[data-node-id="142"]')!.getAttribute('data-draft')).toBe('true');
    expect(host.querySelectorAll('path.gn-flow-edge--flow')).toHaveLength(17);
    expect(host.querySelectorAll('path.gn-flow-edge--blocks')).toHaveLength(1);
    expect(host.querySelectorAll('path.gn-flow-edge--loop')).toHaveLength(3);
    // the arrowhead: every leads_to path points at this stage's own marker; the blocks link has none
    const arrow = host.querySelector('marker')!.id;
    expect(host.querySelector('path[data-edge-id="140>141"]')!.getAttribute('marker-end')).toBe(`url(#${arrow})`);
    expect(host.querySelector('path[data-edge-id="150~144"]')!.hasAttribute('marker-end')).toBe(false);
    expect(host.querySelector('.gn-flow-pill--start')!.textContent).toBe('Start');
    expect(host.querySelector('.gn-flow-pill--end')!.textContent).toBe('End');
    expect(host.querySelectorAll('.gn-flow-pill--start, .gn-flow-pill--end')).toHaveLength(2);
    expect(host.querySelector('.gn-flow-edge-label[data-edge-id="144>147"]')!.textContent).toBe('Yes');
    // 144 is 176 x 108 ("Client approves scope?" wraps to 2 lines in 109 px; 108 is the floor)
    expect(host.querySelector('[data-node-id="144"] svg.gn-flow-node__diamond polygon')!.getAttribute('points')).toBe('88,1 175,54 88,107 1,54');
    expect(host.querySelector('[data-node-id="141"] svg')).toBeNull();
  });

  it('29.251 a Decision shows its outcome and, from two passes, "Pass n", as two chips and never one string with a middle dot; control: a ticket and a pending Decision show none', async () => {
    // 141 is a TICKET handed an outcome and two passes: only a Decision draws chips, so it must still show none
    const scene = await sceneOf({ '144': { outcome: 'Yes', passCount: 2 }, '151': { outcome: 'No', passCount: 1 }, '141': { outcome: 'Yes', passCount: 2 } });
    const { stage, host } = mount();
    stage.setScene(scene);
    const chips = (id: string) => [...host.querySelectorAll(`[data-node-id="${id}"] .gn-flow-node__outcome`)].map((c) => c.textContent);
    expect(chips('144')).toEqual(['Yes', 'Pass 2']);
    expect(chips('151')).toEqual(['No']);
    expect(chips('141')).toEqual([]);
    expect(host.textContent).not.toContain(' · ');
    const pending = await sceneOf({ '144': { outcome: null, passCount: 1 } });
    stage.setScene(pending);
    expect(chips('144')).toEqual([]);
    expect(host.querySelector('[data-node-id="144"] .gn-flow-node__chips')).toBeNull();
  });

  it('29.252 a second scene REUSES the elements it still has, removes what is gone and adds what is new; control: a ticket removed from the input leaves no element behind', async () => {
    const scene = await sceneOf();
    const { stage, host } = mount();
    stage.setScene(scene);
    const kept = host.querySelector('[data-node-id="140"]');
    // d1 comes AFTER 147 in the input order, so a cache keyed by position would hand it a different element
    const later = host.querySelector('[data-node-id="d1"]');
    const smaller: Scene = { ...scene, nodes: scene.nodes.filter((n) => n.node.id !== '147'), edges: scene.edges.filter((e) => !e.edge.id.includes('147')) };
    stage.setScene(smaller, 'glide');
    expect(host.querySelector('[data-node-id="140"]')).toBe(kept);
    expect(host.querySelector('[data-node-id="d1"]')).toBe(later);
    expect(host.querySelector('[data-node-id="147"]')).toBeNull();
    expect(host.querySelector('[data-edge-id="144>147"]')).toBeNull();
    expect(host.querySelector('.gn-flow-edge-label[data-edge-id="144>147"]')).toBeNull();
    expect(host.querySelectorAll('.gn-flow-node')).toHaveLength(12);
    stage.setScene(scene, 'glide');
    expect(host.querySelectorAll('.gn-flow-node')).toHaveLength(13);
    expect(host.querySelector('[data-node-id="147"]')!.classList.contains('gn-flow__enter')).toBe(true);
    expect(host.querySelector('[data-node-id="140"]')!.classList.contains('gn-flow__enter')).toBe(false);
  });

  it('29.252 glide is a class on the layer that clears after 240 ms; reduced motion never sets it; control: the first scene never glides', async () => {
    const scene = await sceneOf();
    const timers: Array<[() => void, number]> = [];
    const { stage, host } = mount({ reducedMotion: () => false, schedule: (cb, ms) => void timers.push([cb, ms]) });
    stage.setScene(scene, 'first');
    expect(host.querySelector('.gn-flow__layer--glide')).toBeNull();
    stage.setScene(scene, 'glide');
    expect(host.querySelector('.gn-flow__layer--glide')).not.toBeNull();
    expect(timers).toHaveLength(1);
    expect(timers[0]![1]).toBe(260); // GLIDE_MS 240 + 20 ms so the 240 ms transition has finished
    timers.at(-1)![0]();
    expect(host.querySelector('.gn-flow__layer--glide')).toBeNull();
    const reduced = mount({ reducedMotion: () => true, schedule: () => undefined });
    reduced.stage.setScene(scene, 'glide');
    expect(reduced.host.querySelector('.gn-flow__layer--glide')).toBeNull();
    expect(reduced.host.querySelector('.gn-flow__enter')).toBeNull();
  });

  it('29.252 selection sets aria-current on that node only; a flash is added and then removed; reduced motion adds none', async () => {
    const scene = await sceneOf();
    const timers: Array<() => void> = [];
    const { stage, host } = mount({ reducedMotion: () => false, schedule: (cb) => void timers.push(cb) });
    stage.setScene(scene);
    stage.setSelected('144');
    expect(host.querySelectorAll('[aria-current="true"]')).toHaveLength(1);
    expect(host.querySelector('[data-node-id="144"]')!.getAttribute('aria-current')).toBe('true');
    stage.setSelected('141');
    expect(host.querySelector('[data-node-id="144"]')!.hasAttribute('aria-current')).toBe(false);
    stage.highlight(['145']);
    expect(host.querySelector('[data-node-id="145"]')!.classList.contains('gn-flow-node--flash')).toBe(true);
    expect(host.querySelectorAll('.gn-flow-node--flash')).toHaveLength(1);
    timers.forEach((t) => t());
    expect(host.querySelector('[data-node-id="145"]')!.classList.contains('gn-flow-node--flash')).toBe(false);
    const calm = mount({ reducedMotion: () => true, schedule: () => undefined });
    calm.stage.setScene(scene);
    calm.stage.highlight(['145']);
    expect(calm.host.querySelector('.gn-flow-node--flash')).toBeNull();
  });
});

describe('taps are geometry (the camera holds the pointer, so no click reaches a node)', () => {
  it('29.253 a short still tap on a node picks it, a second within 350 ms opens it, the "+" handle adds; control: a drag of 20 px and a slow press pick nothing', async () => {
    const scene = await sceneOf();
    const { stage, host } = mount();
    stage.setScene(scene);
    stage.attachCamera(fakeCamera());
    const picks: unknown[] = [];
    const opened: string[] = [];
    const added: string[] = [];
    stage.on({ onPick: (p) => picks.push(p), onOpen: (id) => opened.push(id), onAdd: (id) => added.push(id) });
    const vp = host.querySelector('.gn-flow')!;
    vp.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({}) });
    const node = scene.nodes.find((n) => n.node.id === '141')!.rect;
    const cx = node.x + 10;
    const cy = node.y + 10;
    const tap = (t: number) => {
      vp.dispatchEvent(stamp('pointerdown', cx, cy, t));
      vp.dispatchEvent(stamp('pointerup', cx, cy, t + 50));
    };
    tap(1000);
    expect(picks.at(-1)).toEqual({ kind: 'node', id: '141' });
    expect(opened).toEqual([]);
    tap(1200);
    expect(opened).toEqual(['141']);
    // control: two taps 400 ms apart (up at 2050, then 2450) are two picks, not an open
    tap(2000);
    tap(2400);
    expect(opened).toEqual(['141']);
    // the handle follows the selected node
    stage.setSelected('141');
    const h = handleRect(node, 'landscape');
    vp.dispatchEvent(stamp('pointerdown', h.x + 5, h.y + 5, 3000));
    vp.dispatchEvent(stamp('pointerup', h.x + 5, h.y + 5, 3040));
    expect(added).toEqual(['141']);
    expect(picks.at(-1)).toEqual({ kind: 'node', id: '141' }); // the handle's tap adds; it is not also a pick
    // control: a drag and a long press
    const before = picks.length;
    vp.dispatchEvent(stamp('pointerdown', cx, cy, 4000));
    vp.dispatchEvent(stamp('pointerup', cx + 20, cy, 4050));
    vp.dispatchEvent(stamp('pointerdown', cx, cy, 5000));
    vp.dispatchEvent(stamp('pointerup', cx, cy, 5900));
    expect(picks.length).toBe(before);
  });

  it('29.253 Enter opens and N adds the selected node; nothing happens with no selection; control: Ctrl+N is left alone', async () => {
    const scene = await sceneOf();
    const { stage, host } = mount();
    stage.setScene(scene);
    const opened: string[] = [];
    const added: string[] = [];
    stage.on({ onOpen: (id) => opened.push(id), onAdd: (id) => added.push(id) });
    const vp = host.querySelector('.gn-flow')!;
    vp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(opened).toEqual([]);
    stage.setSelected('150');
    vp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    vp.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', bubbles: true }));
    vp.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true, bubbles: true }));
    expect(opened).toEqual(['150']);
    expect(added).toEqual(['150']);
  });

  it('29.253 pickAt: the handle beats the node, a note beats nothing, outside is null; control: the handle exists only for the node it follows', async () => {
    const scene = await sceneOf();
    const node = scene.nodes.find((n) => n.node.id === '141')!.rect;
    const h = handleRect(node, 'landscape');
    const mid = { x: h.x + h.width / 2, y: h.y + h.height / 2 };
    expect(pickAt(scene, mid, '141')).toEqual({ kind: 'add', id: '141' });
    expect(pickAt(scene, mid, '140')).toBeNull();
    expect(pickAt(scene, { x: node.x + 5, y: node.y + 5 }, null)).toEqual({ kind: 'node', id: '141' });
    expect(pickAt(scene, { x: -50, y: -50 }, null)).toBeNull();
    // the handle's own geometry, by hand: 6 px after the shape on the flow's axis, 22 px square, centred on the other axis
    expect(handleRect({ x: 100, y: 100, width: 140, height: 64 }, 'landscape')).toEqual({ x: 246, y: 121, width: 22, height: 22 });
    expect(handleRect({ x: 100, y: 100, width: 140, height: 64 }, 'portrait')).toEqual({ x: 159, y: 170, width: 22, height: 22 });
    // zoom 0.2 draws the handle 4 screen px wide: it is still found from 20 screen px away (100 world px), and not from 40 (200)
    expect(pickAt(scene, { x: mid.x + 100, y: mid.y }, '141', 0.2)).toEqual({ kind: 'add', id: '141' });
    expect(pickAt(scene, { x: mid.x + 100, y: mid.y }, '141', 1)).toBeNull(); // control: at 1:1 the same world distance is a miss
    expect(pickAt(scene, { x: mid.x + 200, y: mid.y }, '141', 0.2)).toBeNull();
    // a note is picked before the node under it, and carries its ticket and whether it is the "+N notes" block.
    // n1 OVERLAPS 141 (141 spans y..y+64; n1 spans y+10..y+50, "more" spans y+58..y+98), so the order of the loops is what decides.
    const note = { id: 'n1', ticketId: '141', rect: { x: node.x + 10, y: node.y + 10, width: 100, height: 40 }, lines: ['Brief'], more: null };
    const withNote = { ...scene, notes: [note, { ...note, id: 'more', rect: { ...note.rect, y: note.rect.y + 48 }, more: 2 }] };
    expect(pickAt(scene, { x: note.rect.x + 5, y: note.rect.y + 5 }, null)).toEqual({ kind: 'node', id: '141' }); // control: the node is under it
    expect(pickAt(withNote, { x: note.rect.x + 5, y: note.rect.y + 5 }, null)).toEqual({ kind: 'note', id: 'n1', ticketId: '141', more: null });
    expect(pickAt(withNote, { x: note.rect.x + 5, y: note.rect.y + 53 }, null)).toEqual({ kind: 'note', id: 'more', ticketId: '141', more: 2 });
    // the handle beats a note lying under it; control: without the handle that spot is the note
    const over = { ...note, id: 'over', rect: { ...h } };
    expect(pickAt({ ...scene, notes: [over] }, mid, '141')).toEqual({ kind: 'add', id: '141' });
    expect(pickAt({ ...scene, notes: [over] }, mid, null)).toEqual({ kind: 'note', id: 'over', ticketId: '141', more: null });
  });

  it('29.253 the "+" handle is drawn only while someone listens for it: with no onAdd the selected node has no handle and the spot is not a tap target; control: with onAdd it appears', async () => {
    const scene = await sceneOf();
    const { stage, host } = mount();
    stage.attachCamera(fakeCamera());
    stage.setScene(scene);
    stage.setSelected('141');
    expect(host.querySelector('.gn-flow__add')).toBeNull();
    const node = scene.nodes.find((n) => n.node.id === '141')!.rect;
    const h = handleRect(node, 'landscape');
    const picks: unknown[] = [];
    stage.on({ onPick: (p) => picks.push(p) });
    host.querySelector('.gn-flow')!.dispatchEvent(stamp('pointerdown', h.x + 11, h.y + 11, 0));
    host.querySelector('.gn-flow')!.dispatchEvent(stamp('pointerup', h.x + 11, h.y + 11, 50));
    expect(picks).toEqual([null]);
    const added: string[] = [];
    stage.on({ onPick: (p) => picks.push(p), onAdd: (id) => added.push(id) });
    // placed after 141 (140 x 64): 140 + 6 along x, 64 / 2 - 22 / 2 = 21 down
    expect((host.querySelector('.gn-flow__add') as HTMLElement).style.transform).toBe(`translate(${node.x + 146}px, ${node.y + 21}px)`);
    expect((host.querySelector('.gn-flow__add') as HTMLElement).hidden).toBe(false);
    host.querySelector('.gn-flow')!.dispatchEvent(stamp('pointerdown', h.x + 11, h.y + 11, 100));
    host.querySelector('.gn-flow')!.dispatchEvent(stamp('pointerup', h.x + 11, h.y + 11, 150));
    expect(added).toEqual(['141']);
  });

  it('29.253 dragging from the "+" handle onto another node links them and the camera never sees that pointerdown; control: a drop on empty space links nothing, a drag from a plain node is the camera\'s, and with no onLink (the phone) the handle only taps', async () => {
    const scene = await sceneOf();
    const { stage, host } = mount();
    stage.setScene(scene);
    stage.attachCamera(fakeCamera());
    const linked: Array<[string, string]> = [];
    const added: string[] = [];
    stage.on({ onLink: (a, b) => linked.push([a, b]), onAdd: (id) => added.push(id) });
    const vp = host.querySelector('.gn-flow')!;
    vp.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({}) });
    // a stand-in for the camera: a listener added AFTER the stage's, on the same element
    let cameraSaw = 0;
    vp.addEventListener('pointerdown', () => (cameraSaw += 1));
    const from = scene.nodes.find((n) => n.node.id === '141')!.rect;
    const to = scene.nodes.find((n) => n.node.id === '150')!.rect;
    const h = handleRect(from, 'landscape');
    const handle = { x: h.x + 5, y: h.y + 5 };
    stage.setSelected('141');
    vp.dispatchEvent(stamp('pointerdown', handle.x, handle.y, 1000));
    expect(cameraSaw).toBe(0);
    vp.dispatchEvent(stamp('pointermove', handle.x + 40, handle.y + 40, 1100));
    expect(host.querySelector<SVGPathElement>('.gn-flow-rubber')!.style.display).toBe('');
    vp.dispatchEvent(stamp('pointermove', to.x + 10, to.y + 10, 1200));
    expect(host.querySelector('[data-node-id="150"]')!.getAttribute('data-link-target')).toBe('true');
    vp.dispatchEvent(stamp('pointerup', to.x + 10, to.y + 10, 1300));
    expect(linked).toEqual([['141', '150']]);
    expect(added).toEqual([]);
    expect(host.querySelector<SVGPathElement>('.gn-flow-rubber')!.style.display).toBe('none');
    expect(host.querySelector('[data-link-target]')).toBeNull();
    // control 1: dropped on empty space
    vp.dispatchEvent(stamp('pointerdown', handle.x, handle.y, 2000));
    vp.dispatchEvent(stamp('pointermove', 5, 5, 2100));
    vp.dispatchEvent(stamp('pointerup', 5, 5, 2200));
    expect(linked).toHaveLength(1);
    // control 2: a press on a plain node is passed on to the camera
    vp.dispatchEvent(stamp('pointerdown', to.x + 10, to.y + 10, 3000));
    expect(cameraSaw).toBe(1);
    vp.dispatchEvent(stamp('pointerup', to.x + 10, to.y + 10, 3050));
    // control 3: a still press on the handle is a tap, not a link
    stage.setSelected('141');
    vp.dispatchEvent(stamp('pointerdown', handle.x, handle.y, 4000));
    vp.dispatchEvent(stamp('pointerup', handle.x, handle.y, 4040));
    expect(added).toEqual(['141']);
    expect(linked).toHaveLength(1);
    // control 4: Escape abandons a drag
    vp.dispatchEvent(stamp('pointerdown', handle.x, handle.y, 5000));
    vp.dispatchEvent(stamp('pointermove', to.x + 10, to.y + 10, 5100));
    vp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    vp.dispatchEvent(stamp('pointerup', to.x + 10, to.y + 10, 5200));
    expect(linked).toHaveLength(1);
    // control 4b: Escape gives the pointer back and forgets the press, so the release is not a tap
    const released: number[] = [];
    (vp as HTMLElement).releasePointerCapture = (id: number) => void released.push(id);
    const tapsBefore = added.length;
    vp.dispatchEvent(Object.assign(stamp('pointerdown', handle.x, handle.y, 5500), { pointerId: 7 }));
    vp.dispatchEvent(stamp('pointermove', to.x + 10, to.y + 10, 5600));
    vp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(released).toEqual([7]);
    vp.dispatchEvent(stamp('pointerup', handle.x, handle.y, 5640)); // a still, short release ON the handle: would be an add if `down` survived
    expect(added).toHaveLength(tapsBefore);
    // control 4c: pointercancel abandons a drag the same way (rubber hidden, no link target, no tap afterwards)
    vp.dispatchEvent(stamp('pointerdown', handle.x, handle.y, 5700));
    vp.dispatchEvent(stamp('pointermove', to.x + 10, to.y + 10, 5800));
    expect(host.querySelector('[data-node-id="150"]')!.getAttribute('data-link-target')).toBe('true');
    vp.dispatchEvent(stamp('pointercancel', to.x + 10, to.y + 10, 5850));
    expect(host.querySelector<SVGPathElement>('.gn-flow-rubber')!.style.display).toBe('none');
    expect(host.querySelector('[data-link-target]')).toBeNull();
    vp.dispatchEvent(stamp('pointerup', handle.x, handle.y, 5880));
    expect(added).toHaveLength(tapsBefore);
    expect(linked).toHaveLength(1);
    // control 5: with no onLink the same press reaches the camera
    stage.on({ onAdd: (id) => added.push(id) });
    const before = cameraSaw;
    vp.dispatchEvent(stamp('pointerdown', handle.x, handle.y, 6000));
    expect(cameraSaw).toBe(before + 1);
  });
});

describe('fit and centre', () => {
  it('29.254 fit shows the whole flow centred and never magnifies past 1:1 or shrinks below the floor; control: centring puts the rect\'s middle at the viewport\'s middle', () => {
    const vp = { width: 1000, height: 600 };
    // the padded viewport is 952 x 552
    const small = fitCamera({ width: 200, height: 100 }, vp);
    expect(small).toEqual({ zoom: 1, x: -400, y: -250 });
    const big = fitCamera({ width: 2000, height: 700 }, vp);
    expect(big.zoom).toBeCloseTo(0.476, 9); // 952 / 2000 (552 / 700 = 0.789 is the looser side)
    expect(big.x).toBeCloseTo(-50.420168, 5); // (2000 - 1000 / 0.476) / 2
    expect(big.y).toBeCloseTo(-280.252101, 5); // (700 - 600 / 0.476) / 2
    expect(fitCamera({ width: 90000, height: 90000 }, vp).zoom).toBe(0.2);
    // an empty flow and a one-node flow never produce a NaN or an infinite camera
    for (const bounds of [{ width: 0, height: 0 }, { width: 1, height: 1 }, { width: 0, height: 500 }]) {
      const c = fitCamera(bounds, vp);
      expect([c.x, c.y, c.zoom].every(Number.isFinite)).toBe(true);
      expect(c.zoom).toBeGreaterThanOrEqual(0.2);
      expect(c.zoom).toBeLessThanOrEqual(1);
    }
    expect(fitCamera({ width: 100, height: 100 }, { width: 10, height: 10 }).zoom).toBe(0.2); // a viewport smaller than its padding
    expect(fitCamera({ width: 1, height: 1 }, { width: 10, height: 10 }).zoom).toBe(1); // ...and a one-node flow in it still gets the 1px floor of the padded viewport, not a negative one
    expect(ZOOM).toEqual({ min: 0.2, max: 2.5 });
    const c = centreCamera({ x: 100, y: 100, width: 140, height: 64 }, vp, 1);
    expect(c.x + 500).toBe(170);
    expect(c.y + 300).toBe(132);
    expect(c.zoom).toBe(1);
    // at zoom 2 the viewport covers 500 x 300 world px, so the rect's middle (170, 132) sits 250 and 150 in
    expect(centreCamera({ x: 100, y: 100, width: 140, height: 64 }, vp, 2)).toEqual({ zoom: 2, x: -80, y: -18 });
    expect(centreCamera({ x: 0, y: 0, width: 1, height: 1 }, vp, 99).zoom).toBe(2.5);
  });

  it('29.254 fit() and focusNode() ask the camera; with no camera they do nothing', async () => {
    const real = await sceneOf();
    // pinned bounds and a pinned 144, so the camera targets are numbers worked out by hand (the fit test's 2000 x 700 and 140 x 64 at (100, 100))
    const scene: Scene = { ...real, width: 2000, height: 700, nodes: real.nodes.map((n) => (n.node.id === '144' ? { ...n, rect: { x: 100, y: 100, width: 140, height: 64 } } : n)) };
    const { stage, host } = mount();
    stage.setScene(scene);
    stage.fit(); // no camera: nothing to ask, and nothing throws
    stage.focusNode('144');
    const cam = fakeCamera();
    stage.attachCamera(cam);
    const vp = host.querySelector('.gn-flow') as HTMLElement;
    Object.defineProperty(vp, 'clientWidth', { value: 1000 });
    Object.defineProperty(vp, 'clientHeight', { value: 600 });
    stage.fit(true);
    expect(cam.calls).toHaveLength(1);
    const [fitTarget, fitOptions] = cam.calls[0] as [{ x: number; y: number; zoom: number }, unknown];
    expect(fitOptions).toEqual({ instant: true, maxMs: 450 });
    expect(fitTarget.zoom).toBeCloseTo(0.476, 9);
    expect(fitTarget.x).toBeCloseTo(-50.420168, 5);
    expect(fitTarget.y).toBeCloseTo(-280.252101, 5);
    stage.focusNode('144');
    expect(cam.calls).toHaveLength(2);
    // the identity camera is at zoom 1, above the 0.8 floor, so 144's middle (170, 132) lands at the viewport's middle (500, 300)
    expect(cam.calls[1]).toEqual([{ zoom: 1, x: -330, y: -168 }, { instant: false }]);
    stage.focusNode('nope');
    expect(cam.calls).toHaveLength(2);
    vi.useRealTimers();
  });
});
