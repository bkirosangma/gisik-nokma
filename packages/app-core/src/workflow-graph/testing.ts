import type { FlowEdgeRead, FlowNodeRead, FlowRead } from '@gisik-nokma/domain';

/**
 * Builders for tests of the Workflow graph (subpath `@gisik-nokma/app-core/workflow-graph/testing`, so app-core's own tests and
 * the web panel's tests build a `FlowRead` the same way). Nothing here is read by shipped code.
 */
export function readNode(id: string, over: Partial<FlowNodeRead> = {}): FlowNodeRead {
  return {
    id,
    key: over.draft === true ? null : `GN-${id}`,
    draft: false,
    title: `Title ${id}`,
    kind: 'ticket',
    typeId: 'task',
    parentId: null,
    projectId: 'p1',
    state: { id: 'todo', name: 'To do', category: 'open' },
    initialStateName: 'To do',
    assigneeId: null,
    assigneeName: null,
    dueDate: null,
    waitForAll: false,
    estimate: null,
    reworkEstimate: null,
    round: 1,
    outcome: null,
    passes: [],
    resolution: null,
    alternates: [],
    periods: [],
    planned: [],
    actual: null,
    tray: null,
    notes: [],
    pin: { notes: 0, attachments: 0 },
    ...over,
  };
}

export function readEdge(from: string, to: string, label: string | null = null, over: Partial<FlowEdgeRead> = {}): FlowEdgeRead {
  return { id: `${from}>${to}`, kind: 'leads_to', from, to, label, loop: false, taken: 0, takenPasses: [], chosen: null, ...over };
}

export function blocksEdge(from: string, to: string): FlowEdgeRead {
  return { id: `${from}~${to}`, kind: 'blocks', from, to, label: null, loop: false, taken: 0, takenPasses: [], chosen: null };
}

/** A read from nodes (given in flow order) and edges; FL-3's start and end are derived from the `leads_to` edges. */
export function readOf(nodes: FlowNodeRead[], edges: FlowEdgeRead[], over: Partial<FlowRead> = {}): FlowRead {
  const flow = edges.filter((e) => e.kind === 'leads_to');
  return {
    flowId: [...nodes.map((n) => n.id)].sort()[0] ?? '',
    rootId: nodes[0]?.id ?? '',
    truncated: false,
    reached: nodes.length,
    start: nodes.filter((n) => !flow.some((e) => e.to === n.id)).map((n) => n.id),
    end: nodes.filter((n) => !flow.some((e) => e.from === n.id)).map((n) => n.id),
    order: nodes.map((n) => n.id),
    nodes,
    edges,
    autoMoves: [],
    draftCount: nodes.filter((n) => n.draft).length,
    ...over,
  };
}

const DONE = { id: 'done', name: 'Done', category: 'terminal' } as const;
const DOING = { id: 'doing', name: 'In progress', category: 'active' } as const;

/**
 * Eight steps with every feature in them: a Decision that has been decided twice (pass 1 Yes, then pass 2 No), the "Yes" ticket
 * closed Not taken in pass 2, a loop, a draft, a ticket that waits for all, and two notes. `C` is the ticket the sheet is open on.
 *
 *   S > A > D "Build in-house?" (Yes > B, No > C)   B > E   C > E   E > F   F > G (a draft, the End)   D > A "Needs rework" (a loop)
 *   C blocks F.  N blocks C, but N is not in the flow (a hidden ticket): that edge is a hole.
 */
export function decisionRead(): FlowRead {
  const nodes = [
    readNode('S', { key: 'GN-160', title: 'Write homepage copy', state: DONE, assigneeName: 'Tengsim Marak' }),
    readNode('A', { key: 'GN-161', title: 'Design homepage', state: DONE, assigneeName: 'Tengsim Marak', notes: [{ id: 'n1', title: 'Pitch brief' }, { id: 'n2', title: 'Client call' }] }),
    readNode('D', {
      key: 'GN-162',
      title: 'Build the page in-house?',
      kind: 'decision',
      typeId: 'decision',
      state: DONE,
      assigneeName: 'Ama Rangsa',
      outcome: 'No',
      passes: [
        { pass: 1, outcome: 'Yes', by: 'u1', at: '2026-09-25T06:10:00Z', revisions: [] },
        { pass: 2, outcome: 'No', by: 'u1', at: '2026-10-02T10:35:00Z', revisions: [] },
      ],
    }),
    readNode('B', { key: 'GN-163', title: 'Build the page in-house', state: DONE, resolution: { kind: 'not-taken', decisionTicketId: 'D', outcome: 'No', pass: 2 } }),
    readNode('C', { key: 'GN-165', title: 'Brief the agency', state: DOING, assigneeName: 'Ama Rangsa' }),
    readNode('E', { key: 'GN-166', title: 'Review the agency build', waitForAll: true, round: 2 }),
    readNode('F', { key: 'GN-168', title: 'Launch the new homepage' }),
    readNode('G', { draft: true, title: 'Announce the launch' }),
  ];
  const edges = [
    readEdge('S', 'A'),
    readEdge('A', 'D'),
    readEdge('D', 'B', 'Yes', { chosen: false, taken: 1, takenPasses: [1] }),
    readEdge('D', 'C', 'No', { chosen: true, taken: 1, takenPasses: [2] }),
    readEdge('B', 'E'),
    readEdge('C', 'E'),
    readEdge('E', 'F'),
    readEdge('F', 'G'),
    readEdge('D', 'A', 'Needs rework', { loop: true, chosen: false, taken: 0, takenPasses: [] }),
    blocksEdge('C', 'F'),
    blocksEdge('N', 'C'),
  ];
  // `N` is not in the flow: its blocks edge must be dropped and not counted (a hole is never a dangling arrow).
  return readOf(nodes, edges, { rootId: 'C' });
}
