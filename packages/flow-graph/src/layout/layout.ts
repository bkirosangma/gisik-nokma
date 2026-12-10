import type { FlowLayout, LayoutInput, LayoutOptions } from '../types.js';
import type { LayoutEngine } from './elk.js';
import { fromElkGraph } from './from-elk.js';
import { toElkGraph } from './graph-input.js';

/** One full layout, pure of the DOM (the engine is injected): ELK lays the flow out as one strip. T2 adds the fold. */
export async function layoutFlow(engine: LayoutEngine, input: LayoutInput, options: LayoutOptions): Promise<FlowLayout> {
  return fromElkGraph(await engine.layout(toElkGraph(input, options)), input);
}
