import { describe, expect, it } from 'vitest';
import type { ClientStreamFrame } from '../../src/data-source.js';
import { subscribeScope } from '../../src/timeline-graph/scope-feed.js';

const event = (ws: string, workspaceSeq: number): ClientStreamFrame =>
  ({ type: 'event', envelope: { type: 'ticket.transitioned', workspaceId: ws, workspaceSeq, entity: { kind: 'ticket', id: 'T' }, payload: {} } }) as unknown as ClientStreamFrame;

function harness(asOf: Record<string, number> | null) {
  const subs = new Map<string, (f: ClientStreamFrame) => void>();
  const stopped: string[] = [];
  const source = {
    subscribe: (ws: string, _after: number, cb: (f: ClientStreamFrame) => void) => {
      subs.set(ws, cb);
      return () => { stopped.push(ws); };
    },
  };
  const state = { asOf };
  const got: Array<[string, string]> = [];
  const feed = subscribeScope(source, ['A', 'B'], () => state.asOf, (f, ws) => got.push([ws, f.type === 'event' ? String(f.envelope.workspaceSeq) : f.type]));
  return { subs, stopped, state, got, feed };
}

describe('29.310 subscribeScope', () => {
  it('29.310 subscribeScope drops an event at asOf and delivers one above it, per workspace with its OWN head; control: A\'s head does not gate B', () => {
    const h = harness({ A: 3, B: 9 });
    h.subs.get('A')?.(event('A', 3));
    h.subs.get('A')?.(event('A', 4));
    h.subs.get('B')?.(event('B', 4)); // 4 > A's head 3 but <= B's head 9: dropped
    h.subs.get('B')?.(event('B', 9));
    h.subs.get('B')?.(event('B', 10));
    expect(h.got).toEqual([['A', '4'], ['B', '10']]);
    h.feed.stop();
    expect(h.stopped.sort()).toEqual(['A', 'B']);
  });

  it('29.310 subscribeScope before any answer delivers nothing; missedSince is true for a newer frame, false for one at the head, and consumed by the call', () => {
    const newer = harness(null);
    newer.subs.get('B')?.(event('B', 6));
    expect(newer.got).toEqual([]);
    expect(newer.feed.missedSince({ A: 1, B: 5 })).toBe(true);
    expect(newer.feed.missedSince({ A: 1, B: 5 })).toBe(false); // consumed
    const same = harness(null);
    same.subs.get('B')?.(event('B', 5));
    expect(same.feed.missedSince({ A: 1, B: 5 })).toBe(false); // control: at the head is not news
    const purged = harness(null);
    purged.subs.get('A')?.({ type: 'purge', workspaceId: 'A', entityId: 'T' });
    expect(purged.feed.missedSince({ A: 1, B: 5 })).toBe(true);
  });

  it('29.310 subscribeScope ignores caught-up in every state and a workspace the answer does not cover; control: a covered one is delivered', () => {
    const before = harness(null);
    before.subs.get('A')?.({ type: 'caught-up' } as ClientStreamFrame);
    expect(before.feed.missedSince({ A: 0 })).toBe(false);
    const h = harness({ A: 3 }); // B is not covered
    h.subs.get('A')?.({ type: 'caught-up' } as ClientStreamFrame);
    h.subs.get('B')?.(event('B', 50));
    expect(h.got).toEqual([]);
    h.subs.get('A')?.(event('A', 4));
    expect(h.got).toEqual([['A', '4']]);
  });
});
