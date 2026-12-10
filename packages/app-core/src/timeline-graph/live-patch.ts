import { istDayOf, planFlow, segmentsFor, type TimelineDetail, type TimelineEntry, type TimelineFlow, type TimelineFlowNode } from '@gisik-nokma/domain';

export type EventClass = 'patch' | 'stale' | 'ignore';
export type PatchResult = 'patched' | 'stale' | 'ignored';
export type PatchableCore = { items: TimelineEntry[]; flows: TimelineFlow[]; details: Map<string, TimelineDetail> };
export type InputEvent = { type: string; entityId: string; payload: Record<string, unknown> };

/**
 * D-W4-10. `patch`: the event is an INPUT of the plan and the client can re-plan it (dates, estimate, wait-for-all, title, a new link inside one
 * flow). `stale`: it moves periods, membership of the scope, visibility or pin counts, which derive from facts the client does not hold: refetch.
 * `ignore`: it cannot change any drawn fact. The table is EXPLICIT per type, and a census test iterates the registry, so a new event type must be
 * classified here to pass. (Written from `domainRegistry.registrations()` on the release tip, 39 watched types.)
 */
export const EVENT_CLASS: Readonly<Record<string, EventClass>> = {
  'ticket.field_set': 'patch',
  'ticket.link_added': 'patch',
  'ticket.link_removed': 'stale',
  'ticket.created': 'stale',
  'ticket.transitioned': 'stale',
  'ticket.closed': 'stale',
  'ticket.reopened': 'stale',
  'ticket.decided': 'stale',
  'ticket.workflow_rebound': 'stale',
  'ticket.published': 'stale',
  'ticket.discarded': 'stale',
  'ticket.assigned': 'stale',
  'ticket.collaborator_added': 'stale',
  'ticket.collaborator_removed': 'stale',
  'ticket.deleted': 'stale',
  'ticket.restored': 'stale',
  'ticket.reparented': 'stale',
  'ticket.ranked': 'ignore',
  'visibility.set': 'stale',
  'membership.granted': 'stale',
  'membership.revoked': 'stale',
  'project.created': 'stale',
  'project.updated': 'stale',
  'project.archived': 'stale',
  'project.restored': 'stale',
  'project.deleted': 'stale',
  'project.undeleted': 'stale',
  'project.member_added': 'stale',
  'project.member_removed': 'stale',
  'note.created': 'stale',
  'note.deleted': 'stale',
  'note.restored': 'stale',
  'note.moved': 'stale',
  'note.scope_set': 'stale',
  'note.attached': 'stale',
  'note.detached': 'stale',
  'note.renamed': 'ignore',
  'note.body_set': 'ignore',
  'attachment.added': 'stale',
};
const WATCHED = /^(ticket|visibility|membership|project|note|attachment)\./;
/** Unknown inside a watched prefix is `stale`, never `ignore`: a future type that moves a bar must not be silently dropped. */
export function classifyEvent(type: string): EventClass {
  const known = EVENT_CLASS[type];
  if (known !== undefined) return known;
  return WATCHED.test(type) ? 'stale' : 'ignore';
}

const PLAN_FIELDS = new Set(['startDate', 'dueDate', 'estimate', 'reworkEstimate', 'waitForAll']);
const dayOf = (v: unknown): string | null => (v !== null && typeof v === 'object' && typeof (v as { date?: unknown }).date === 'string' ? (v as { date: string }).date : null);
const numOf = (v: unknown): number | null => (typeof v === 'number' ? v : null);

function withField(n: TimelineFlowNode, fieldId: string, value: unknown): TimelineFlowNode {
  switch (fieldId) {
    case 'startDate': return { ...n, explicitStart: dayOf(value) };
    case 'dueDate': return { ...n, explicitDue: dayOf(value) };
    case 'estimate': return { ...n, estimate: numOf(value) };
    case 'reworkEstimate': return { ...n, reworkEstimate: numOf(value) };
    default: return { ...n, waitForAll: value === true }; // `true` is the only value the claim schema knows; null clears
  }
}

/**
 * Re-plan one flow and rewrite the segments of its members that have entries. `null` when the tray would change (that is a server page).
 * Known limit: a member with no entry (out of scope under Me / a project, or on the tray) that now has segments also answers `null`: the core cannot
 * tell those two apart, so the answer errs to a refetch, never to a wrong bar.
 */
function replan(core: PatchableCore, flow: TimelineFlow, today: string): PatchableCore | null {
  const plan = planFlow({ nodes: flow.nodes, edges: flow.edges.filter((e) => e.kind === 'leads_to').map(({ from, to, label }) => ({ sourceId: from, targetId: to, label })) });
  const items = core.items.map((e) => ({ ...e }));
  const details = new Map(core.details);
  for (const n of flow.nodes) {
    const np = plan.get(n.id);
    if (np === undefined) continue;
    const i = items.findIndex((e) => e.id === n.id);
    const periods = n.periods.map((p) => ({ start: istDayOf(p.start), end: p.end === null ? null : istDayOf(p.end), pass: p.pass })); // FlowNode periods are instants
    const prevStub = i === -1 ? undefined : (items[i] as TimelineEntry).segments.find((x) => x.type === 'stub'); // FlowNode has no close time: keep the server's stub day
    const segments = segmentsFor({ periods, planned: np.intervals, notTaken: n.notTaken, closedDay: prevStub?.start ?? null, today });
    // A held detail carries plan-derived fields (the same derivation as the server's `assembleScope`): re-derive them with the segments.
    const held = details.get(n.id);
    if (held !== undefined) {
      const firstPlanned = np.intervals.find((p) => p.pruned !== true);
      details.set(n.id, {
        ...held,
        dueDate: n.explicitDue,
        estimate: n.estimate,
        waitForAll: n.waitForAll,
        basis: firstPlanned?.basis ?? null,
        startsBeforePredecessor: np.intervals.some((p) => p.startsBeforePredecessor === true),
      });
    }
    const wasDrawn = i !== -1;
    const nowDrawn = segments.length > 0;
    if (wasDrawn !== nowDrawn && n.notTaken === null) return null; // tray membership changed: a server page
    if (wasDrawn) items[i] = { ...(items[i] as TimelineEntry), segments };
  }
  return { ...core, items, details };
}

/** Apply one live event to the core without mutating it. `stale` means "refetch"; `next` is then the input core, unchanged. */
export function applyInputEvent(core: PatchableCore, ev: InputEvent, today: string): { next: PatchableCore; result: PatchResult } {
  const stale = { next: core, result: 'stale' as const };
  const cls = classifyEvent(ev.type);
  if (cls === 'ignore') return { next: core, result: 'ignored' };
  if (cls === 'stale') return stale;
  if (ev.type === 'ticket.field_set') {
    const fieldId = String(ev.payload['fieldId']);
    if (fieldId === 'title') {
      const d = core.details.get(ev.entityId);
      if (d === undefined) return stale; // nothing drawn yet to rename: the chunk will bring it
      const details = new Map(core.details).set(ev.entityId, { ...d, title: String(ev.payload['value'] ?? '') });
      return { next: { ...core, details }, result: 'patched' };
    }
    if (!PLAN_FIELDS.has(fieldId)) return { next: core, result: 'ignored' };
    const flow = core.flows.find((f) => !f.truncated && f.nodes.some((n) => n.id === ev.entityId));
    if (flow === undefined) return stale; // a singleton has no plan inputs in the index
    const nextFlow = { ...flow, nodes: flow.nodes.map((n) => (n.id === ev.entityId ? withField(n, fieldId, ev.payload['value']) : n)) };
    const re = replan(core, nextFlow, today);
    if (re === null) return stale;
    return { next: { ...re, flows: core.flows.map((f) => (f === flow ? nextFlow : f)) }, result: 'patched' };
  }
  if (ev.type === 'ticket.link_added') {
    // `from` is a link filed on a DRAFT's stream (drafts R42) and a withheld other end arrives as a null `targetId`: neither is a plain in-flow edge.
    if (ev.payload['kind'] !== 'leads_to' || ev.payload['from'] !== undefined || typeof ev.payload['targetId'] !== 'string') return stale;
    const target = ev.payload['targetId'];
    const flow = core.flows.find((f) => !f.truncated && f.nodes.some((n) => n.id === ev.entityId) && f.nodes.some((n) => n.id === target));
    if (flow === undefined) return stale; // between flows or singletons: components merge, refetch
    const label = typeof ev.payload['label'] === 'string' ? ev.payload['label'] : null;
    const nextFlow = { ...flow, edges: [...flow.edges, { from: ev.entityId, to: target, kind: 'leads_to' as const, label }] };
    const re = replan(core, nextFlow, today);
    if (re === null) return stale;
    return { next: { ...re, flows: core.flows.map((f) => (f === flow ? nextFlow : f)) }, result: 'patched' };
  }
  return stale;
}
