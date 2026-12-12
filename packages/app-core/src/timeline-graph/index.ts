/**
 * The Timeline graph's drawing layer (WTG Part 4 T2): day arithmetic, the draw list, its bucket index and the windowed
 * painter. `attachDriver` is re-exported so the browser harness measures the product's own bridge to Part 1's adapter;
 * `bridge.ts` stays the only file here that imports `@gisik-nokma/viewport`.
 */
export * from './days.js';
export * from './draw-types.js';
export * from './draw-index.js';
export * from './painter.js';
export { attachDriver, packLanes, pointsToPath, router, scrollTo, type AttachOptions, type Windowed } from './bridge.js';
/** The client data layer (WTG Part 4 T4): scope, live patch, cache, feed and the hook. `useIstToday` lives in apps/web (it reads the clock; this directory is clock-free). */
export * from './scope.js';
export * from './live-patch.js';
export * from './scope-cache.js';
export * from './scope-feed.js';
export * from './use-timeline-scope.js';
/** The sheet's Timeline view (WTG Part 4 T5): geometry, copy, the flow-to-scene model, the scene builder, the toolbar, legend and tray, the shell and the live wrapper. */
export * from './geometry.js';
export * from './labels.js';
export * from './model.js';
export * from './scene.js';
export * from './toolbar.js';
export * from './legend.js';
export * from './tray.js';
export * from './timeline-graph.js';
export * from './ticket-timeline.js';
