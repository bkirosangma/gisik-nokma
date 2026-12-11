import type { FlowRead, FlowNodeRead } from '@gisik-nokma/domain';
import type { Orientation, SceneEdge, SceneInput, SceneNode } from '@gisik-nokma/flow-graph';
import { edgeTooltip, notTakenChip, notTakenTooltip } from './flow-sentences.js';

export type SceneOptions = { phone: boolean; orientation: Orientation; showNotes: boolean };

/** "Ama Rangsa" is "AR", "Ama" is "AM"; nobody is `null`. Code points, not UTF-16 units, so a name in any script is not cut in half. */
export function initialsOf(name: string | null): string | null {
  const words = (name ?? '').trim().split(/\s+/).filter((w) => w !== '');
  if (words.length === 0) return null;
  const letters = (word: string): string[] => [...word];
  const first = letters(words[0]!)[0]!;
  const second = words.length > 1 ? letters(words[words.length - 1]!)[0]! : (letters(words[0]!)[1] ?? '');
  return `${first}${second}`.toLocaleUpperCase('en');
}

/**
 * A `FlowRead` as the drawing package's input (D-W3-15: the nodes keep the read's flow order and nothing here re-sorts them).
 * Start and End pills come from the read's FL-3 lists; the Show notes switch empties each ticket's notes; an edge whose end is
 * not in the read is dropped (a hole, never a dangling arrow).
 */
export function sceneInputOf(read: FlowRead, options: SceneOptions): SceneInput {
  const byId = new Map(read.nodes.map((n) => [n.id, n] as const));
  const starts = new Set(read.start);
  const ends = new Set(read.end);
  const nodes = read.nodes.map(
    (n: FlowNodeRead): SceneNode => ({
      id: n.id,
      shape: n.kind,
      key: n.draft ? null : n.key,
      title: n.title,
      draft: n.draft,
      statusWord: n.state.name,
      category: n.state.category,
      assigneeInitials: initialsOf(n.assigneeName),
      round: n.round,
      waitForAll: n.waitForAll,
      start: starts.has(n.id),
      end: ends.has(n.id),
      notTaken: n.resolution === null ? null : { chip: notTakenChip(n.resolution.pass), tooltip: notTakenTooltip(n, byId) },
      outcome: n.kind === 'decision' ? n.outcome : null,
      passCount: n.passes.length,
      notes: options.showNotes ? n.notes.map((note) => ({ id: note.id, title: note.title })) : [],
    }),
  );
  const edges = read.edges
    .filter((e) => byId.has(e.from) && byId.has(e.to))
    .map(
      (e): SceneEdge => ({ id: e.id, kind: e.kind, source: e.from, target: e.to, label: e.label, loop: e.loop, taken: e.taken, chosen: e.chosen, tooltip: edgeTooltip(e, byId) }),
    );
  return { nodes, edges, orientation: options.orientation, phone: options.phone };
}

export type FlowSummary = { tickets: number; leadsTo: number; blocks: number; notes: number; drafts: number; waitsForAll: boolean };

/** FL-4 and WG-6: the header's numbers. `notes` counts DISTINCT notes: one note attached to two tickets is one note. */
export function flowSummary(read: FlowRead): FlowSummary {
  const notes = new Set<string>();
  for (const node of read.nodes) for (const note of node.notes) notes.add(note.id);
  const ids = new Set(read.nodes.map((n) => n.id));
  const drawn = read.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  return {
    tickets: read.nodes.length,
    leadsTo: drawn.filter((e) => e.kind === 'leads_to').length,
    blocks: drawn.filter((e) => e.kind === 'blocks').length,
    notes: notes.size,
    drafts: read.draftCount,
    waitsForAll: read.nodes.some((n) => n.waitForAll),
  };
}

export type LegendItem =
  | { kind: 'waits' | 'draft' | 'note' | 'not-taken' | 'loop'; label: string }
  | { kind: 'status'; label: string; category: 'open' | 'active' | 'terminal' };

/**
 * The legend (FL-4, WG-1): the specials that appear in THIS flow, then each state name that appears, with its category dot, so a
 * colour is never the only way to read a status (WG-10). Order is stable: specials first, then states in flow order.
 */
export function legendOf(read: FlowRead, showNotes: boolean): LegendItem[] {
  const summary = flowSummary(read);
  const items: LegendItem[] = [];
  if (summary.waitsForAll) items.push({ kind: 'waits', label: 'Waits for all incoming' });
  if (read.nodes.some((n) => n.draft)) items.push({ kind: 'draft', label: 'Draft' });
  if (showNotes && summary.notes > 0) items.push({ kind: 'note', label: 'Note' });
  if (read.nodes.some((n) => n.resolution !== null)) items.push({ kind: 'not-taken', label: 'Not taken' });
  if (read.edges.some((e) => e.loop)) items.push({ kind: 'loop', label: 'Loop, times taken' });
  const seen = new Set<string>();
  for (const node of read.nodes) {
    if (seen.has(node.state.name)) continue;
    seen.add(node.state.name);
    items.push({ kind: 'status', label: node.state.name, category: node.state.category });
  }
  return items;
}
