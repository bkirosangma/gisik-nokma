import { CameraAdapter } from '@gisik-nokma/viewport';
import { FlowStage, ZOOM, buildScene, createElkEngine, layoutFlow, layoutInputOf, type LayoutInput, type SceneInput, type SceneNode } from '@gisik-nokma/flow-graph';
import { mockupFlow, syntheticFlow } from '@gisik-nokma/flow-graph/testing';
import { themeStylesheet } from '@gisik-nokma/ui/tokens';
import '@gisik-nokma/ui/ui.css';
// planner ruling 2026-10-04: T5-Q5 (the mockup comparison mounts the approved mockup's REAL fields: T4's scene fixture, the same
// titles, keys, state words, loops and Blocks link the stage tests draw; Vite serves it from the workspace)
import { mockupScene } from '../../flow-graph/test/scene/fixture.js';
// planner ruling 2026-10-04: T1-Q1 (Vite emits the worker as an asset; a bare specifier in `new URL` is not resolved)
import elkWorkerUrl from 'elkjs/lib/elk-worker.min.js?url';

// The stage's geometry lives in ui.css (no `will-change`: 20.026 forbids it in the sheet) and its colours in the token sheet (as `stress.tsx:3-4, 21-23` loads
// them): without both, the page pans an unstyled, unpositioned DOM and measures nothing the product ships.
const themeTag = document.createElement('style');
themeTag.textContent = themeStylesheet();
document.head.appendChild(themeTag);

const canvas = document.createElement('canvas').getContext('2d')!;
canvas.font = '600 13px system-ui, sans-serif';
const measure = (text: string): number => canvas.measureText(text).width;
const labelSize = (text: string): { width: number; height: number } => ({ width: Math.ceil(measure(text)) + 16, height: 22 });

function sceneInputOf(flow: LayoutInput): SceneInput {
  const hasIn = new Set(flow.edges.map((e) => e.target));
  const hasOut = new Set(flow.edges.map((e) => e.source));
  const nodes: SceneNode[] = flow.nodes.map((n, i) => ({
    id: n.id, shape: n.shape, key: `GN-${i + 100}`, title: `Step ${i} of the synthetic flow`, draft: false,
    statusWord: i % 3 === 0 ? 'Done' : i % 3 === 1 ? 'In progress' : 'Backlog', category: i % 3 === 0 ? 'terminal' : i % 3 === 1 ? 'active' : 'open',
    assigneeInitials: i % 2 === 0 ? 'AR' : null, round: 1, waitForAll: false, start: !hasIn.has(n.id), end: !hasOut.has(n.id), notTaken: null, outcome: null, passCount: 0, notes: [],
  }));
  return {
    nodes,
    edges: flow.edges.map((e) => ({ id: e.id, kind: 'leads_to', source: e.source, target: e.target, label: e.label, loop: e.loop, taken: 0, chosen: null, tooltip: null })),
    orientation: flow.orientation,
    phone: false,
  };
}

type PanResult = { n: number; frames: number; fps: number; worstMs: number; p99Ms: number; moves: number; transform: string };

async function pan(adapter: CameraAdapter, layer: HTMLElement, seconds: number, n: number): Promise<PanResult> {
  const intervals: number[] = [];
  let last = performance.now();
  const end = last + seconds * 1000;
  let x = 0;
  let dir = -1;
  let moves = 0;
  let transform = layer.style.transform;
  await new Promise<void>((done) => {
    const tick = (t: number): void => {
      intervals.push(t - last);
      last = t;
      x += dir * 14;
      if (x < -2400 || x > 0) dir = -dir;
      adapter.camera({ x, y: -120 + (x % 40) }, { instant: true });
      if (layer.style.transform !== transform) moves += 1;
      transform = layer.style.transform;
      if (t < end) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
  intervals.shift(); // the first interval spans the page's own setup
  const total = intervals.reduce((a, b) => a + b, 0);
  const sorted = [...intervals].sort((a, b) => a - b);
  return { n, frames: intervals.length, fps: intervals.length / (total / 1000), worstMs: sorted[sorted.length - 1]!, p99Ms: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))]!, moves, transform };
}

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const n = Number(params.get('n') ?? '300');
  // planner ruling 2026-10-04: T5-Q5. `?still=1&select=<id>&theme=light|dark` is the mockup comparison page (Step 4): it mirrors
  // T7's `FlowCanvas` (one `FlowStage` under the camera, fitted) on the approved mockup's real fields, selects one node so the
  // selection ring is drawn, sets the theme, and does not pan.
  const still = params.has('still');
  if (params.get('theme') === 'dark') document.documentElement.dataset['theme'] = 'dark';
  const flow = n === 13 ? mockupFlow('landscape') : syntheticFlow(n, Math.round(n * 1.33), 4);
  const input = still ? mockupScene('landscape') : sceneInputOf(flow);
  const ctx = { measure, labelSize };
  const engine = createElkEngine(() => new Worker(elkWorkerUrl));
  const layout = await layoutFlow(engine, layoutInputOf(input, ctx), ctx);
  engine.terminate();
  const scene = buildScene(input, layout, ctx);
  const host = document.getElementById('host')!;
  const stage = new FlowStage(host); // first: its listeners must run before the camera's
  const adapter = new CameraAdapter({ element: stage.viewport, layer: stage.layer, minZoom: ZOOM.min, maxZoom: ZOOM.max });
  stage.attachCamera(adapter);
  stage.setScene(scene, 'first');
  stage.fit(true);
  if (still) {
    stage.setSelected(params.get('select'));
    (window as unknown as { __flowPan: unknown }).__flowPan = { done: true, still: true, nodes: scene.nodes.length, edges: scene.edges.length, userAgent: navigator.userAgent };
    document.getElementById('out')!.textContent = `mockup: ${scene.nodes.length} nodes, selected ${params.get('select') ?? 'none'}, ${params.get('theme') ?? 'light'}`;
    return;
  }
  await new Promise((r) => requestAnimationFrame(() => r(null))); // settle
  const result = await pan(adapter, stage.layer, 3, scene.nodes.length);
  (window as unknown as { __flowPan: unknown }).__flowPan = { done: true, ...result, nodes: scene.nodes.length, edges: scene.edges.length, userAgent: navigator.userAgent };
  document.getElementById('out')!.textContent = `${result.n} nodes: ${result.fps.toFixed(1)} fps, worst ${result.worstMs.toFixed(1)} ms, p99 ${result.p99Ms.toFixed(1)} ms`;
}
void main();
