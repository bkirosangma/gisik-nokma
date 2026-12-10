import { mockupFlow } from '../../src/testing/fixtures.js';
import type { SceneEdge, SceneInput, SceneNode } from '../../src/scene/types.js';
import type { Orientation } from '../../src/types.js';

const TITLES: Record<string, string> = {
  '140': 'Kick-off call', '141': 'Draft the pitch', '142': 'Team builds the deck', '143': 'Collect the references', '144': 'Client approves scope?',
  '145': 'Revise the scope', '147': 'Pitch is approved', d1: 'Budget fits?', '146': 'Cut features', dA: 'Alternate plan', '150': 'Final review', '151': 'Client decides', dEnd: 'Launch',
};

/** The approved mockup's flow as scene input: a status word on every node, three loops, one Blocks link. */
export function mockupScene(orientation: Orientation = 'landscape', overrides: Record<string, Partial<SceneNode>> = {}): SceneInput {
  const flow = mockupFlow(orientation);
  const hasIn = new Set(flow.edges.map((e) => e.target));
  const hasOut = new Set(flow.edges.map((e) => e.source));
  const nodes: SceneNode[] = flow.nodes.map((n, i) => ({
    id: n.id,
    shape: n.shape,
    key: `GN-${n.id.replace(/\D/g, '') || 900 + i}`,
    title: TITLES[n.id] ?? n.id,
    draft: false,
    statusWord: i < 3 ? 'Done' : i < 5 ? 'In progress' : 'Backlog',
    category: i < 3 ? 'terminal' : i < 5 ? 'active' : 'open',
    assigneeInitials: i % 2 === 0 ? 'AR' : null,
    round: 1,
    waitForAll: false,
    start: !hasIn.has(n.id),
    end: !hasOut.has(n.id),
    notTaken: null,
    outcome: null,
    passCount: 0,
    notes: [],
    ...overrides[n.id],
  }));
  const edges: SceneEdge[] = flow.edges.map((e) => ({ id: e.id, kind: 'leads_to', source: e.source, target: e.target, label: e.label, loop: e.loop, taken: 0, chosen: null, tooltip: null }));
  edges.push({ id: '150~144', kind: 'blocks', source: '150', target: '144', label: null, loop: false, taken: 0, chosen: null, tooltip: null });
  return { nodes, edges, orientation, phone: false };
}
