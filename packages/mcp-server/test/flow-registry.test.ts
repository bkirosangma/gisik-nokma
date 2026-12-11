import { describe, expect, it } from 'vitest';
import { allTools } from '../src/tools/register.js';
import { fakeFlow } from './fixtures/flow-fixtures.js';
import { TOOL_NAMES_BY_MODULE } from './fixtures/tool-names.js';
import { SWEEP } from './fixtures/tool-sweep.js';

const FLOW = ['set_wait_for_all', 'get_flow', 'get_timeline', 'resolve_decision', 'publish_flow'];
const UNDO: Record<string, RegExp> = {
  set_wait_for_all: /Turn it off again/,
  resolve_decision: /Revise it, or clear it with outcome null, to undo\./,
  publish_flow: /cannot be undone/,
};

describe('29.389 the flow tools in the registry', () => {
  it('29.389 registered once, contiguous in the final order, each with a sweep entry and an honest undo sentence', () => {
    const tools = allTools(fakeFlow().session);
    const names = tools.map((t) => t.name);
    expect(TOOL_NAMES_BY_MODULE.flow).toEqual(FLOW);
    const at = names.indexOf(FLOW[0]!);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(names.slice(at, at + FLOW.length)).toEqual(FLOW); // contiguous, in the plan's order
    expect(new Set(names).size).toBe(names.length); // no tool twice (a merge of two plans would show here)
    for (const n of FLOW) expect(Object.keys(SWEEP), `${n} has a sweep entry`).toContain(n);
    for (const [name, pattern] of Object.entries(UNDO)) {
      expect(tools.find((t) => t.name === name)?.description, `${name} says how to undo`).toMatch(pattern);
    }
    // control: the pattern is not vacuous: a tool that says nothing about undo does not match it
    expect(tools.find((t) => t.name === 'get_flow')?.description).not.toMatch(/cannot be undone/);
  });
});
