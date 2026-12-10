import type { FlowEdgeRead, FlowNodeRead, FlowRead } from '@gisik-nokma/domain';

export const fnode = (id: string, over: Partial<FlowNodeRead> = {}): FlowNodeRead => ({
  id, key: `GN-${id}`, draft: false, title: `Title ${id}`, kind: 'ticket', typeId: 'task', parentId: null, projectId: 'P1',
  state: { id: 'todo', name: 'To do', category: 'open' }, initialStateName: 'Backlog', assigneeId: null, assigneeName: null, dueDate: null,
  waitForAll: false, estimate: 2, reworkEstimate: null, round: 1, outcome: null, passes: [], resolution: null, alternates: [], periods: [],
  planned: [{ pass: 1, start: '2026-10-05', end: '2026-10-06', basis: 'explicit', pruned: false }], actual: null, tray: null, notes: [], pin: { notes: 0, attachments: 0 }, ...over,
});
export const fedge = (from: string, to: string, over: Partial<FlowEdgeRead> = {}): FlowEdgeRead => ({
  id: `${from}>${to}`, kind: 'leads_to', from, to, label: null, loop: false, taken: 0, takenPasses: [], chosen: null, ...over,
});
export const fflow = (nodes: FlowNodeRead[], edges: FlowEdgeRead[], over: Partial<FlowRead> = {}): FlowRead => ({
  flowId: nodes[0]?.id ?? 'F', rootId: nodes[0]?.id ?? 'F', truncated: false, reached: nodes.length, start: [], end: [], order: nodes.map((n) => n.id), nodes, edges, autoMoves: [], draftCount: 0, ...over,
});
