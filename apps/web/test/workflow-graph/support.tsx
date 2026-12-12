import ELK from 'elkjs/lib/elk.bundled.js';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import type { FlowRead } from '@gisik-nokma/domain';
import { engineFromInstance } from '@gisik-nokma/flow-graph';
import type { PanelDeps } from '../../src/workflow-graph/panel-deps.js';
import type { FlowActions } from '../../src/workflow-graph/flow-actions.js';
import type { ActionResult } from '../../src/workflow-graph/inspector-actions.js';
import { WorkflowView, type WorkflowViewProps } from '../../src/workflow-graph/workflow-view.js';

type Ctor = new () => { layout(graph: never): Promise<unknown> };
const Elk = ((ELK as unknown as { default?: Ctor }).default ?? ELK) as unknown as Ctor;

/** A camera at the identity that records what it was asked: screen px = world px, so a test can tap by a card's own coordinates. */
export function fakeCamera() {
  return { toWorld: (p: { x: number; y: number }) => p, getCamera: () => ({ x: 0, y: 0, zoom: 1 }), camera: vi.fn(), destroy: vi.fn() };
}

/** ELK in-process, a fixed-width measure, a camera that records, and a container `width` px wide. Build ONE per test: `deps` is a dependency of the view's effects. */
export type FakeDeps = PanelDeps & { cam: ReturnType<typeof fakeCamera> };
export function fakeDeps(width = 1000): FakeDeps {
  const cam = fakeCamera();
  return {
    engine: engineFromInstance(new Elk()),
    context: { measure: (text) => text.length * 6, labelSize: (text) => ({ width: text.length * 7 + 16, height: 22 }) },
    createCamera: () => cam,
    fontsReady: async () => undefined,
    measureWidth: () => width,
    reducedMotion: () => false,
    cam,
  };
}

const done = async (): Promise<ActionResult> => ({ ok: true });

/** Every write answers done; a test overrides the one it is about. */
export function fakeActions(over: Partial<FlowActions> = {}): FlowActions {
  return {
    setWaitForAll: vi.fn(done),
    setReworkEstimate: vi.fn(done),
    relabel: vi.fn(done),
    removeLink: vi.fn(done),
    createStep: vi.fn(done),
    addLink: vi.fn(done),
    publishFlow: vi.fn(async () => ({ ok: true as const, published: 1 })),
    previewDecide: vi.fn(async () => ({ ok: true as const, plan: { moves: [], hiddenMoves: false, started: [], blocked: null } })),
    decide: vi.fn(done),
    ...over,
  };
}

export function mountView(read: FlowRead | null, over: Partial<WorkflowViewProps> = {}, deps: FakeDeps = fakeDeps()) {
  const props: WorkflowViewProps = {
    workspaceId: 'w1',
    ticketId: read?.rootId ?? 'x',
    selected: null,
    onSelect: vi.fn(),
    onShowLinks: vi.fn(),
    read,
    error: null,
    onRetry: vi.fn(),
    deps,
    actions: fakeActions(),
    ...over,
  };
  const utils = render(<WorkflowView {...props} />);
  return { ...utils, props, deps, update: (next: Partial<WorkflowViewProps>) => utils.rerender(<WorkflowView {...props} {...next} />) };
}

/** The centre of a drawn card in the camera's (identity) coordinates, read from the element the stage placed. */
export function centreOfCard(container: HTMLElement, id: string): { x: number; y: number } {
  const card = container.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
  if (card === null) throw new Error(`no card for ${id}`);
  const at = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(card.style.transform);
  if (at === null) throw new Error(`card ${id} has no transform`);
  return { x: Number(at[1]) + Number.parseFloat(card.style.width) / 2, y: Number(at[2]) + Number.parseFloat(card.style.height) / 2 };
}

/** jsdom has no PointerEvent; the stage reads clientX, clientY and timeStamp, which a MouseEvent carries. */
export const press = (type: string, at: { x: number; y: number }, t: number): Event =>
  Object.defineProperty(new MouseEvent(type, { clientX: at.x, clientY: at.y, bubbles: true }), 'timeStamp', { value: t });

/** The centre of a drawn note block (one per ticket it is attached to; `more` is the "+N notes" block, whose id is `more`). */
export function centreOfNote(container: HTMLElement, noteId: string, ticketId: string): { x: number; y: number } {
  const block = container.querySelector<HTMLElement>(`[data-note-id="${noteId}"][data-ticket-id="${ticketId}"]`);
  if (block === null) throw new Error(`no note block ${noteId} on ${ticketId}`);
  const at = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(block.style.transform);
  if (at === null) throw new Error(`note ${noteId} has no transform`);
  return { x: Number(at[1]) + Number.parseFloat(block.style.width) / 2, y: Number(at[2]) + Number.parseFloat(block.style.height) / 2 };
}

/** A quick tap at a point of the canvas, by the camera's identity coordinates. */
export function tapAt(container: HTMLElement, at: { x: number; y: number }, t: number): void {
  const host = container.querySelector('.gn-flow')!;
  host.dispatchEvent(press('pointerdown', at, t));
  host.dispatchEvent(press('pointerup', at, t + 40));
}
