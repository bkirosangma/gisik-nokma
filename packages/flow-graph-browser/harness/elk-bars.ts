import { createElkEngine, layoutFlow } from '@gisik-nokma/flow-graph';
import { mockupFlow, syntheticFlow } from '@gisik-nokma/flow-graph/testing';
import type { LayoutInput } from '@gisik-nokma/flow-graph';
// planner ruling 2026-10-04: T1-Q1 (Vite emits the worker as an asset and hands back its URL; a bare specifier in `new URL` is not resolved)
import elkWorkerUrl from 'elkjs/lib/elk-worker.min.js?url';

const labelSize = (text: string): { width: number; height: number } => ({ width: text.length * 7 + 16, height: 20 });
const RUNS = 30;

type Row = { name: string; nodes: number; edges: number; cold: number | null; p50: number; p95: number; max: number };
const percentile = (sorted: number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]!;

async function row(name: string, flow: LayoutInput, cold: boolean): Promise<Row> {
  // ONE engine per row: the Worker is created on its first layout, so the first call includes the worker load (the cold figure).
  const engine = createElkEngine(() => new Worker(elkWorkerUrl));
  const started = performance.now();
  await layoutFlow(engine, flow, { labelSize });
  const first = performance.now() - started;
  const times: number[] = [];
  for (let i = 0; i < RUNS; i += 1) {
    const t = performance.now();
    await layoutFlow(engine, flow, { labelSize });
    times.push(performance.now() - t);
  }
  engine.terminate();
  times.sort((a, b) => a - b);
  return { name, nodes: flow.nodes.length, edges: flow.edges.length, cold: cold ? Math.round(first) : null, p50: Math.round(percentile(times, 0.5)), p95: Math.round(percentile(times, 0.95)), max: Math.round(times[times.length - 1]!) };
}

async function main(): Promise<void> {
  const phone = new URLSearchParams(location.search).has('phone');
  const longTasks: number[] = [];
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) longTasks.push(Math.round(entry.duration));
  });
  try {
    observer.observe({ type: 'longtask', buffered: true });
  } catch {
    // longtask is Chromium-only; on another engine the list stays empty and the result says so
  }
  const rows: Row[] = [];
  rows.push(await row('13/17 mockup', mockupFlow('landscape'), true));
  rows.push(await row('60/80', syntheticFlow(60, 80, 5), false));
  if (!phone) {
    rows.push(await row('150/200', syntheticFlow(150, 200, 3), false));
    rows.push(await row('300/400', syntheticFlow(300, 400, 4), false));
  }
  const result = { done: true, phone, rows, longTasks, userAgent: navigator.userAgent, hardwareConcurrency: navigator.hardwareConcurrency };
  (window as unknown as { __elkBars: unknown }).__elkBars = result;
  document.getElementById('out')!.textContent = JSON.stringify(result, null, 2);
}

void main();
