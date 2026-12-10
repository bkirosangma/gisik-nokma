// The one test-side file that names `elkjs`: the in-process engine, so layout tests run without a Worker.
import ELK from 'elkjs/lib/elk.bundled.js';
import { engineFromInstance, type LayoutEngine } from '../../src/layout/elk.js';

type Ctor = new () => { layout(graph: never): Promise<unknown> };
const Elk = ((ELK as unknown as { default?: Ctor }).default ?? ELK) as unknown as Ctor;

export function inProcessEngine(): LayoutEngine {
  return engineFromInstance(new Elk());
}

/** A fixed-width label measure for tests: 7 px a character plus a 16 px pill, 20 px high (the mockup's pill). */
export const labelSize = (text: string): { width: number; height: number } => ({ width: text.length * 7 + 16, height: 20 });
