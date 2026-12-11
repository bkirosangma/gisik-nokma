import type { Packer, Router } from '../../../src/timeline-graph/scene.js';

/** A deterministic fake packer for the pure cases; the real one runs in `scene-real-router.test.ts` (29.317, 29.320). */
export const greedy: Packer = (items) => {
  const rowOf = new Map<string, number>();
  const rowCount = new Map<string, number>();
  const ends = new Map<string, number[]>();
  for (const it of [...items].sort((a, b) => a.spans[0]!.start - b.spans[0]!.start || (a.id < b.id ? -1 : 1))) {
    const rows = ends.get(it.lane) ?? [];
    const start = it.spans[0]!.start;
    const end = Math.max(...it.spans.map((s) => s.end));
    let r = rows.findIndex((e) => e < start);
    if (r === -1) {
      r = rows.length;
      rows.push(end);
    } else rows[r] = end;
    ends.set(it.lane, rows);
    rowOf.set(it.id, r);
    rowCount.set(it.lane, rows.length);
  }
  return { rowOf, rowCount };
};
export const straight: Router = {
  edge: (f, t) => ({ d: `M${f.x1} ${(f.y0 + f.y1) / 2}H${t.x0}`, label: { x: (f.x1 + t.x0) / 2, y: f.y0 } }),
  loop: (f, t) => ({ d: `M${f.x0} ${f.y0}C${f.x0} ${f.y0 - 40} ${t.x0} ${t.y0 - 40} ${t.x0} ${t.y0}`, label: { x: (f.x0 + t.x0) / 2, y: f.y0 - 30 } }),
};
