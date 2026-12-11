import { useEffect, useRef, useState } from 'react';
import type { FlowRead } from '@gisik-nokma/domain';
import { diffReads, highlightIds, sceneInputOf, type SceneOptions } from '@gisik-nokma/app-core/workflow-graph';
import { nextScene, type SceneMemory, type SceneStep } from '@gisik-nokma/flow-graph';
import type { PanelDeps } from './panel-deps.js';

export type CanvasFrame = { step: SceneStep; flowId: string; highlight: readonly string[] };

type Memory = SceneMemory & { flowId: string };

/**
 * A read in, a drawable frame out. The scene for a read is computed off the main thread's critical path (ELK runs in its Worker),
 * so the previous frame stays on screen until the new one is ready (spec §9.3), and a result whose read is no longer the latest
 * is dropped. Layout is reused or placed when only a leaf or a status changed (`nextScene`); `highlight` is what a person
 * watching would call changed between the read now shown and the one before it (WG-5).
 */
export function useScene(read: FlowRead | null, options: SceneOptions | null, deps: Pick<PanelDeps, 'engine' | 'context' | 'fontsReady'>): { frame: CanvasFrame | null; error: string | null } {
  const [frame, setFrame] = useState<CanvasFrame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const memory = useRef<Memory | null>(null);
  const shown = useRef<FlowRead | null>(null);
  const issued = useRef(0);
  const phone = options?.phone;
  const orientation = options?.orientation;
  const showNotes = options?.showNotes;

  useEffect(() => {
    if (read === null || phone === undefined || orientation === undefined || showNotes === undefined) return;
    const mine = (issued.current += 1);
    const input = sceneInputOf(read, { phone, orientation, showNotes });
    const previous = memory.current !== null && memory.current.flowId === read.flowId ? memory.current : null;
    void (async () => {
      try {
        if (previous === null) await deps.fontsReady();
        const step = await nextScene(deps.engine, deps.context, input, previous);
        if (mine !== issued.current) return;
        memory.current = { flowId: read.flowId, layout: step.layout, layoutInput: step.layoutInput };
        const change = diffReads(shown.current, read);
        shown.current = read;
        setError(null);
        setFrame({ step, flowId: read.flowId, highlight: highlightIds(change) });
      } catch (cause) {
        if (mine === issued.current) setError(cause instanceof Error ? cause.message : String(cause));
      }
    })();
  }, [read, phone, orientation, showNotes, deps]);

  return { frame, error };
}
