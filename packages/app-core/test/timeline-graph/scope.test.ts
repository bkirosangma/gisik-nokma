import { describe, expect, it } from 'vitest';
import { scopeKey, scopeQuery } from '../../src/timeline-graph/scope.js';

describe('29.308 scope', () => {
  it('29.308 two spellings of one scope are one URL and one key; Me prints mine=1; control: a different project is a different key', () => {
    const a = { workspaceIds: ['B', 'A', 'A'], projectIds: [], mine: false };
    const b = { workspaceIds: ['A', 'B'], projectIds: [], mine: false };
    expect(scopeQuery(a)).toBe('ws=A,B&mine=0');
    expect(scopeQuery(a)).toBe(scopeQuery(b));
    expect(scopeKey(a)).toBe(scopeKey(b));
    expect(scopeQuery({ ...b, projectIds: ['P2', 'P1'], mine: true })).toBe('ws=A,B&proj=P1,P2&mine=1');
    expect(scopeKey({ ...b, projectIds: ['P1'] })).not.toBe(scopeKey(b));
  });
});
