// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRuntime } from '../../src/workflow-graph/runtime.js';

const terminate = vi.fn();
const created: number[] = [];

/** A Worker that answers every ELK message with an empty laid-out graph, and counts its own `terminate`. */
class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor() {
    created.push(1);
  }
  postMessage(message: { id: number }): void {
    setTimeout(() => this.onmessage?.({ data: { id: message.id, data: { id: 'root', children: [], edges: [] } } }), 0);
  }
  terminate = terminate;
}

afterEach(() => {
  vi.unstubAllGlobals();
  terminate.mockClear();
  created.length = 0;
});

describe('29.262 the real runtime owns a Worker and lets go of it', () => {
  it('29.262 dispose() ends the Worker exactly once after a layout; a runtime that never laid out ends nothing', async () => {
    vi.stubGlobal('Worker', FakeWorker);
    const idle = createRuntime();
    idle.dispose();
    expect(created).toHaveLength(0);
    expect(terminate).not.toHaveBeenCalled();

    const runtime = createRuntime();
    await runtime.engine.layout({ id: 'root', children: [], edges: [] } as never);
    expect(created).toHaveLength(1);
    expect(terminate).not.toHaveBeenCalled();
    runtime.dispose();
    expect(terminate).toHaveBeenCalledTimes(1);
  });
});
