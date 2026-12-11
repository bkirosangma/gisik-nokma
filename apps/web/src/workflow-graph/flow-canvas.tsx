'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { FlowStage, type Pick as StagePick } from '@gisik-nokma/flow-graph';
import type { CanvasFrame } from './use-scene.js';
import type { PanelDeps } from './panel-deps.js';

export type FlowCanvasHandle = { focusNode(id: string): void; fit(): void };

export type FlowCanvasProps = {
  frame: CanvasFrame | null;
  /** The canvas is `role="img"`; this is its name (WG-4). The accessible list under it is the real reading order. */
  label: string;
  selectedId: string | null;
  deps: Pick<PanelDeps, 'createCamera' | 'reducedMotion'>;
  onPick: (pick: StagePick | null) => void;
  onOpen: (id: string) => void;
  /** Leave unset and the "+" handle is not drawn. */
  onAdd?: (id: string) => void;
  /** Leave unset where dragging a link is off (the phone: the sheet's Links section does it, WG-4). */
  onLink?: (fromId: string, toId: string) => void;
};

/**
 * The stage in a React shell. The stage owns the DOM inside `.gn-wf-canvas__host`; React owns only the zoom buttons. A scene
 * for a flow not shown before is drawn at once and fitted; a scene for the flow already shown glides what moved (`step.mode`).
 */
export const FlowCanvas = forwardRef<FlowCanvasHandle, FlowCanvasProps>(function FlowCanvas(props, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<FlowStage | null>(null);
  const shownFlow = useRef<string | null>(null);
  const { deps } = props;

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return;
    const stage = new FlowStage(host, deps.reducedMotion === undefined ? {} : { reducedMotion: deps.reducedMotion });
    const camera = deps.createCamera(stage);
    stage.attachCamera(camera);
    stageRef.current = stage;
    return () => {
      camera.destroy();
      stage.destroy();
      stageRef.current = null;
      shownFlow.current = null;
    };
  }, [deps]);

  // Every render: the callbacks are the latest ones, and `onAdd` / `onLink` being present or not decides the handle.
  useEffect(() => {
    stageRef.current?.on({
      onPick: props.onPick,
      onOpen: props.onOpen,
      ...(props.onAdd === undefined ? {} : { onAdd: props.onAdd }),
      ...(props.onLink === undefined ? {} : { onLink: props.onLink }),
    });
  });

  useEffect(() => {
    stageRef.current?.setLabel(props.label);
  }, [props.label, deps]);

  useEffect(() => {
    stageRef.current?.setSelected(props.selectedId);
  }, [props.selectedId, props.frame, deps]);

  const { frame } = props;
  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null || frame === null) return;
    const fresh = shownFlow.current !== frame.flowId || frame.step.mode === 'first';
    stage.setScene(frame.step.scene, fresh || frame.step.mode === 'same' ? 'first' : 'glide');
    if (fresh) stage.fit(true);
    shownFlow.current = frame.flowId;
    if (frame.highlight.length > 0) stage.highlight(frame.highlight);
  }, [frame, deps]);

  useImperativeHandle(ref, () => ({ focusNode: (id) => stageRef.current?.focusNode(id), fit: () => stageRef.current?.fit() }), []);

  return (
    <div className="gn-wf-canvas">
      <div ref={hostRef} className="gn-wf-canvas__host" />
      <div className="gn-wf-zoom" role="group" aria-label="Zoom">
        <button type="button" className="gn-wf-zoom__button" aria-label="Zoom in" onClick={() => stageRef.current?.zoomBy(1.25)}>
          +
        </button>
        <button type="button" className="gn-wf-zoom__button" aria-label="Zoom out" onClick={() => stageRef.current?.zoomBy(0.8)}>
          −
        </button>
        <button type="button" className="gn-wf-zoom__button" aria-label="Fit to screen" onClick={() => stageRef.current?.fit()}>
          ⛶
        </button>
      </div>
    </div>
  );
});
