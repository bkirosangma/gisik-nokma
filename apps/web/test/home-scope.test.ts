import { describe, expect, it } from 'vitest';
import { defaultScope, dueSoonDaysOf, readScope, toScopeArg, writeScope } from '../src/home/home-scope.js';

const KNOWN = [
  { id: 'ws_a', projects: [{ id: 'p_a1' }, { id: 'p_a2' }] },
  { id: 'ws_b', projects: [{ id: 'p_b1' }] },
];
const memory = (initial: string | null = null) => {
  let value = initial;
  return { getItem: () => value, setItem: (_k: string, v: string) => { value = v; }, peek: () => value };
};
const throwing = { getItem: (): string | null => { throw new Error('blocked'); }, setItem: (): void => { throw new Error('blocked'); } };

describe('29.335 the Home scope is remembered and repaired', () => {
  it('29.335 defaults to the current workspace, all projects, Me and Knowledge; a round trip returns the stored scope', () => {
    expect(readScope('ws_a', KNOWN, memory())).toEqual({ workspaceIds: ['ws_a'], projectIds: [], start: 'me', view: 'knowledge' });
    const store = memory();
    const scope = { workspaceIds: ['ws_a', 'ws_b'], projectIds: ['p_a2', 'p_b1'], start: 'everyone' as const, view: 'timeline' as const };
    writeScope(scope, store);
    expect(readScope('ws_a', KNOWN, store)).toEqual(scope);
  });

  it('29.335 a store that throws gives the default and a write that does not throw', () => {
    expect(readScope('ws_a', KNOWN, throwing)).toEqual(defaultScope('ws_a'));
    expect(() => writeScope(defaultScope('ws_a'), throwing)).not.toThrow();
    expect(readScope('ws_a', KNOWN, memory('{not json'))).toEqual(defaultScope('ws_a'));
  });

  it('29.335 an unknown workspace id is dropped; an all-unknown scope falls back to the current workspace but keeps start and view', () => {
    const some = memory(JSON.stringify({ workspaceIds: ['ws_gone', 'ws_b'], projectIds: [], start: 'everyone', view: 'timeline' }));
    expect(readScope('ws_a', KNOWN, some).workspaceIds).toEqual(['ws_b']);
    const none = memory(JSON.stringify({ workspaceIds: ['ws_gone'], projectIds: ['p_a1'], start: 'everyone', view: 'timeline' }));
    expect(readScope('ws_a', KNOWN, none)).toEqual({ workspaceIds: ['ws_a'], projectIds: [], start: 'everyone', view: 'timeline' });
  });

  it('29.335 garbage enums give the defaults; a project of an unselected workspace is dropped (control: one of a selected workspace stays)', () => {
    const garbage = memory(JSON.stringify({ workspaceIds: ['ws_a'], projectIds: [], start: 'nobody', view: 'sideways' }));
    expect(readScope('ws_a', KNOWN, garbage)).toMatchObject({ start: 'me', view: 'knowledge' });
    const mixed = memory(JSON.stringify({ workspaceIds: ['ws_a'], projectIds: ['p_a1', 'p_b1', 'p_nope'], start: 'me', view: 'knowledge' }));
    expect(readScope('ws_a', KNOWN, mixed).projectIds).toEqual(['p_a1']);
  });

  it('29.336 toScopeArg: Me asks for mine and Everyone does not', () => {
    expect(toScopeArg({ ...defaultScope('ws_a'), start: 'me' }).mine).toBe(true);
    expect(toScopeArg({ ...defaultScope('ws_a'), start: 'everyone' }).mine).toBe(false);
    expect(toScopeArg(defaultScope('ws_a')).workspaceIds).toEqual(['ws_a']);
  });
});

describe('29.337 / 29.339 one Due window or none', () => {
  it('29.337 / 29.339 equal windows read their N, different windows and no workspace read null', () => {
    expect(dueSoonDaysOf({ a: 7, b: 7 })).toBe(7);
    expect(dueSoonDaysOf({ a: 7, b: 0 })).toBeNull();
    expect(dueSoonDaysOf({ a: 0 })).toBe(0);
    expect(dueSoonDaysOf({})).toBeNull();
    expect(dueSoonDaysOf({ a: 0, b: 0 })).toBe(0);
  });
});
