import type { FlowCamera, FlowStage, LayoutEngine, SceneContext } from '@gisik-nokma/flow-graph';

/** What the shared camera must do for the stage, and be able to let go of. `CameraAdapter` satisfies it. */
export type PanelCamera = FlowCamera & { destroy(): void };

/**
 * Everything the Workflow view needs from the browser, passed in, so the view is a function of its props: the app builds the real
 * set once (`runtime.ts`); a test passes ELK in-process and a camera that records.
 */
export type PanelDeps = {
  engine: LayoutEngine;
  context: SceneContext;
  createCamera: (stage: FlowStage) => PanelCamera;
  /** Resolves when the web fonts the blocks are measured in are ready: measuring before them lays out with the wrong widths. */
  fontsReady: () => Promise<void>;
  /** The graph container's width in px. The CONTAINER decides portrait, not the device (spec §9.3). */
  measureWidth: (el: HTMLElement) => number;
  reducedMotion?: () => boolean;
};
