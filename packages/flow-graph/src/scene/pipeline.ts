import { diffLayouts, type LayoutDiff } from '../layout/diff.js';
import type { LayoutEngine } from '../layout/elk.js';
import { placeLeaves } from '../layout/incremental.js';
import { layoutFlow } from '../layout/layout.js';
import type { FlowLayout, LayoutInput } from '../types.js';
import { buildScene, layoutInputOf, type SceneContext } from './build-scene.js';
import type { Scene, SceneInput } from './types.js';

/**
 * How a scene came to be, which is what the caller needs to animate it (WG-5, spec §9.3):
 * - `first`: nothing was drawn before; draw at once.
 * - `same`: nothing the layout depends on changed (a state, an outcome, an assignee, a chip): the previous layout was reused, ELK
 *   did not run, nothing moves.
 * - `placed`: only new leaves that something existing leads to; they were placed beside their source, every other node kept its
 *   pixels, ELK did not run.
 * - `relayout`: anything else; ELK ran and the nodes that moved glide.
 */
export type SceneMode = 'first' | 'same' | 'placed' | 'relayout';

/** What the next call needs of this one. */
export type SceneMemory = { layout: FlowLayout; layoutInput: LayoutInput };

export type SceneStep = SceneMemory & {
  scene: Scene;
  mode: SceneMode;
  /** Against the previous layout; `null` for `first`. */
  diff: LayoutDiff | null;
};

/** Everything the layout depends on, as one string: equal keys mean the previous layout is still right. */
export function layoutKey(input: LayoutInput): string {
  return JSON.stringify(input);
}

/**
 * The whole path from the app's `SceneInput` to a drawable `Scene`: measure, then reuse, place or lay out, then route. Pure of the
 * DOM; the engine is injected (a Worker in the app, ELK in-process in tests). The previous layout stays valid until this resolves,
 * so the caller keeps drawing it meanwhile (spec §9.3), and discards a result whose input is no longer the latest.
 */
export async function nextScene(engine: LayoutEngine, ctx: SceneContext, input: SceneInput, previous: SceneMemory | null): Promise<SceneStep> {
  const layoutInput = layoutInputOf(input, ctx);
  if (previous === null) {
    const layout = await layoutFlow(engine, layoutInput, ctx);
    return { scene: buildScene(input, layout, ctx), layout, layoutInput, mode: 'first', diff: null };
  }
  if (layoutKey(previous.layoutInput) === layoutKey(layoutInput)) {
    return { scene: buildScene(input, previous.layout, ctx), layout: previous.layout, layoutInput, mode: 'same', diff: diffLayouts(previous.layout, previous.layout) };
  }
  const placed = placeLeaves(previous.layout, layoutInput, ctx);
  if (placed !== null) {
    return { scene: buildScene(input, placed, ctx), layout: placed, layoutInput, mode: 'placed', diff: diffLayouts(previous.layout, placed) };
  }
  const layout = await layoutFlow(engine, layoutInput, ctx);
  return { scene: buildScene(input, layout, ctx), layout, layoutInput, mode: 'relayout', diff: diffLayouts(previous.layout, layout) };
}
