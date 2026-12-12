import type { FlowLayout, LayoutInput, LayoutOptions } from '../types.js';
import type { LayoutEngine } from './elk.js';
import { foldBands } from './fold.js';
import { fromElkGraph } from './from-elk.js';
import { toElkGraph } from './graph-input.js';

/**
 * One full layout. Pure of the DOM: the engine is injected. ELK lays the flow out as one strip; a landscape strip of more than
 * eight nodes is then folded into bands (`fold.ts`). ELK's own wrapping is NOT used: it dropped or diagonalised routes (T1).
 */
export async function layoutFlow(engine: LayoutEngine, input: LayoutInput, options: LayoutOptions): Promise<FlowLayout> {
  const strip = fromElkGraph(await engine.layout(toElkGraph(input, options)), input);
  return foldBands(strip, input.nodes.map((n) => n.id));
}
