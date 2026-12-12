import type { ReactElement } from 'react';

/** The Graph tab's views, in the order the switch draws them (spec SH-4). */
export type GraphViewId = 'knowledge' | 'workflow' | 'timeline';
export const GRAPH_VIEW_ORDER: readonly GraphViewId[] = ['knowledge', 'workflow', 'timeline'];
export const GRAPH_VIEW_LABEL: Readonly<Record<GraphViewId, string>> = { knowledge: 'Knowledge', workflow: 'Workflow', timeline: 'Timeline' };
export const GRAPH_VIEW_STORAGE_KEY = 'gn.graph.view';

/**
 * What the sheet hands a graph view. `selected` / `onSelect` are the SHEET's, so the Workflow and Timeline views select the
 * same node (Part 4 29.313) and the choice survives a switch of view.
 */
export type GraphSlotProps = {
  workspaceId: string;
  ticketId: string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onOpenTicket?: (id: string) => void;
  /**
   * Return the sheet to Details, where the Links section is (the phone's way to add a next step). With `{ section: 'notes' }`
   * the sheet also scrolls the Notes section of `ticketId` (default: its own ticket) into view once that ticket's Details tab
   * has drawn it: the "+N notes" block (spec WG-7; planner ruling 2026-10-04: T10-Q1). Every caller that passes nothing is unchanged.
   */
  onShowLinks: (open?: { section: 'notes'; ticketId?: string }) => void;
  /**
   * The Timeline view's tray action (`Add dates`, `Add an estimate`): bring the sheet to the field. This ticket's own field is focused on
   * Details; another ticket of the flow is opened in its own sheet (`onOpenTicket`), which is where its fields are. Absent in a host with no sheet.
   */
  onOpenField?: (ticketId: string, field: 'dates' | 'estimate') => void;
};
export type GraphSlotComponent = (props: GraphSlotProps) => ReactElement | null;
export type GraphSlots = Partial<Record<GraphViewId, GraphSlotComponent>>;

export function availableGraphViews(slots: GraphSlots): GraphViewId[] {
  return GRAPH_VIEW_ORDER.filter((id) => slots[id] !== undefined);
}

/** The remembered view if it is still available, else the first drawn, else none. */
export function chooseGraphView(available: readonly GraphViewId[], remembered: string | null): GraphViewId | null {
  if (available.length === 0) return null;
  return available.find((id) => id === remembered) ?? available[0] ?? null;
}

type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem'>;

/** Every access in try/catch: storage can be absent (a private window), blocked, or throw. */
export function readGraphView(storage?: ReadStorage): string | null {
  try {
    return (storage ?? window.localStorage).getItem(GRAPH_VIEW_STORAGE_KEY);
  } catch {
    return null;
  }
}
export function writeGraphView(view: GraphViewId, storage?: WriteStorage): void {
  try {
    (storage ?? window.localStorage).setItem(GRAPH_VIEW_STORAGE_KEY, view);
  } catch {
    // a blocked store only costs the memory of the choice
  }
}
