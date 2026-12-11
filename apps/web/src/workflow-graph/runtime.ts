import { ZOOM, createElkEngine } from '@gisik-nokma/flow-graph';
import { CameraAdapter } from '@gisik-nokma/viewport';
import { browserContext } from './measure.js';
import type { PanelDeps } from './panel-deps.js';

/**
 * The real browser set for the Workflow view: ELK in a Worker (created on the first layout, not before), the shared camera, the
 * page's fonts. `new Worker(new URL(...))` is the form the bundler turns into an asset; `elkjs` is a dependency of this app for
 * that reason. This file is only ever imported by `workflow-panel.tsx`, which `next/dynamic` loads when a Workflow view is shown.
 */
export function createRuntime(): PanelDeps & { dispose(): void } {
  const engine = createElkEngine(() => new Worker(new URL('elkjs/lib/elk-worker.min.js', import.meta.url)));
  return {
    engine,
    context: browserContext(),
    createCamera: (stage) => new CameraAdapter({ element: stage.viewport, layer: stage.layer, minZoom: ZOOM.min, maxZoom: ZOOM.max }),
    fontsReady: async () => {
      await document.fonts?.ready;
    },
    measureWidth: (el) => el.clientWidth,
    dispose: () => engine.terminate(),
  };
}
