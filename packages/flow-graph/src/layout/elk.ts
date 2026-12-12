import ElkModule from 'elkjs/lib/elk-api.js';
import type { ELK as ElkInstance, ELKConstructorArguments } from 'elkjs/lib/elk-api.js';
import type { ElkGraph } from './graph-input.js';

/**
 * The only file in this package that names `elkjs` (spec §9.2; `test/seam.test.ts` checks the RESOLVED imports of the whole
 * TypeScript program, so a side-effect or dynamic import elsewhere is caught too).
 *
 * `elkjs` is CommonJS whose `module.exports` is the constructor AND carries `.default` (the file's last two lines), so a native
 * ESM default import yields the constructor at run time while its `.d.ts` types the default import as the module. The cast below
 * accepts both shapes, which is what a bundler's interop may hand over.
 */
type ElkConstructor = new (args?: ELKConstructorArguments) => ElkInstance;
const Elk = ((ElkModule as unknown as { default?: ElkConstructor }).default ?? ElkModule) as unknown as ElkConstructor;

export type WorkerFactory = (url?: string) => Worker;

/** What the layout needs of ELK, so tests can hand it the in-process engine and the app hands it a worker. */
export interface LayoutEngine {
  layout(graph: ElkGraph): Promise<ElkGraph>;
  terminate(): void;
}

/**
 * ELK in a Web Worker. `workerFactory` is the HOST's, because only the host's bundler knows how to emit the 1.6 MB
 * `elkjs/lib/elk-worker.min.js` as an asset: a Vite host imports its URL (`import elkWorkerUrl from 'elkjs/lib/elk-worker.min.js?url'`)
 * and passes `() => new Worker(elkWorkerUrl)`, because a bare specifier inside `new URL(…, import.meta.url)` is not resolved
 * (planner ruling 2026-10-04, T1-Q1); the web app passes its own bundler's form (T6). The engine is created on the first layout and
 * not before, so a page that never opens a graph never loads the worker.
 */
export function createElkEngine(workerFactory: WorkerFactory): LayoutEngine {
  let elk: ElkInstance | null = null;
  return {
    layout: async (graph) => {
      elk ??= new Elk({ workerFactory });
      return (await elk.layout(graph as never)) as unknown as ElkGraph;
    },
    terminate: () => {
      elk?.terminateWorker();
      elk = null;
    },
  };
}

/** For tests and node scripts: the same API, run in-process (`elkjs/lib/elk.bundled.js` is passed in by the caller, never imported here). */
export function engineFromInstance(instance: { layout(graph: never): Promise<unknown> }): LayoutEngine {
  return { layout: async (graph) => (await instance.layout(graph as never)) as ElkGraph, terminate: () => undefined };
}
