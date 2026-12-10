// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { availableGraphViews, chooseGraphView, GRAPH_VIEW_STORAGE_KEY, readGraphView, writeGraphView, type GraphSlots } from '../../src/views/graph-slots.js';

const slot = (() => null) as GraphSlots['workflow'];

describe("29.257 the Graph tab's views", () => {
  it('29.257 views are listed in the spec order whatever order the slots were given in, and only those mounted; control: none mounted is none', () => {
    expect(availableGraphViews({ timeline: slot, knowledge: slot, workflow: slot })).toEqual(['knowledge', 'workflow', 'timeline']);
    expect(availableGraphViews({ workflow: slot })).toEqual(['workflow']);
    expect(availableGraphViews({})).toEqual([]);
  });

  it('29.257 the remembered view wins when it is still available, otherwise the first; an unknown or null memory falls back; control: nothing available chooses nothing', () => {
    expect(chooseGraphView(['knowledge', 'workflow'], 'workflow')).toBe('workflow');
    expect(chooseGraphView(['knowledge', 'workflow'], 'timeline')).toBe('knowledge');
    expect(chooseGraphView(['knowledge', 'workflow'], 'nonsense')).toBe('knowledge');
    expect(chooseGraphView(['workflow'], null)).toBe('workflow');
    expect(chooseGraphView([], 'workflow')).toBeNull();
  });

  it('29.257 storage that throws is survived on both read and write; control: storage that works round-trips', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readGraphView(blocked)).toBeNull();
    expect(() => writeGraphView('workflow', blocked)).not.toThrow();
    const memory = new Map<string, string>();
    const ok = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) };
    writeGraphView('workflow', ok);
    // The literal key, not the module's constant: a renamed key would otherwise pass (the DOM test reads the literal too).
    expect(GRAPH_VIEW_STORAGE_KEY).toBe('gn.graph.view');
    expect([...memory.entries()]).toEqual([['gn.graph.view', 'workflow']]);
    expect(readGraphView(ok)).toBe('workflow');
  });
});
