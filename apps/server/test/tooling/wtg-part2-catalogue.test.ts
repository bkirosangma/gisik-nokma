import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const CASES = 'test-cases/29-workflow-timeline-graphs.md';
const inPart2 = (n: number) => (n >= 120 && n <= 229) || (n >= 350 && n <= 374) || (n >= 390 && n <= 399);
/** ❌ case lines whose id is a Part 2 id. */
export const openPart2Cases = (md: string) =>
  md.split('\n').flatMap((l) => { const m = /^- ❌ \*\*29\.(\d{3})/.exec(l); return m !== null && inPart2(Number(m[1])) ? [`29.${m[1]}`] : []; });
/** The Features §26 section, from its heading to the next `## `. */
export function section26(md: string): string { const s = md.indexOf('\n## 26.'); const e = md.indexOf('\n## ', s + 1); return md.slice(s, e === -1 ? undefined : e); }
/** Bullets under `<!-- wtg-part2-model T<n> bullet -->`, up to the next comment or heading. */
export function bulletsOf(sec: string, n: number): string[] {
  const at = sec.indexOf(`<!-- wtg-part2-model T${n} bullet -->`);
  if (at === -1) return [];
  const rest = sec.slice(at).split('\n').slice(1);
  const end = rest.findIndex((l) => l.startsWith('<!--') || l.startsWith('#'));
  return (end === -1 ? rest : rest.slice(0, end)).filter((l) => l.startsWith('- '));
}
/** Repo paths named in backticks: a slash, a known extension, no glob or brace; a `:line` suffix is stripped. */
export const pathsIn = (line: string) => [...line.matchAll(/`([\w@./-]+\.(?:ts|tsx|sql|md|css|mjs|json))(?::\d+(?:-\d+)?)?`/g)].map((m) => m[1]!).filter((p) => p.includes('/'));
/** `?`-marked (unverified) bullets. A function so the planted control below exercises the same code as the real check. */
export const unverifiedBullets = (sec: string) => sec.split('\n').filter((l) => /^- \? /.test(l));
/** Every Part 2 case id that has a case line, whatever its marker. */
export const part2CaseIds = (md: string) =>
  md.split('\n').flatMap((l) => { const m = /^- \S+ \*\*29\.(\d{3})/.exec(l); return m !== null && inPart2(Number(m[1])) ? [`29.${m[1]}`] : []; });
/** The 136 ids this plan owns (Global Constraints, Catalogue): 29.120-29.170, 29.180-29.229, 29.350-29.374, 29.390-29.399; 29.171-29.179 stay free. */
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `29.${a + i}`);
export const PART2_IDS = [...range(120, 170), ...range(180, 229), ...range(350, 374), ...range(390, 399)];

it('29.146 no open Part 2 case, a bullet per task, no "?" bullet, no dead path', () => {
  const cases = readFileSync(join(ROOT, CASES), 'utf8');
  const sec = section26(readFileSync(join(ROOT, 'Features.md'), 'utf8'));
  // controls: each function reports a planted fault
  expect(openPart2Cases('- ❌ **29.121 — x**\n- ❌ **29.050 — y**\n- ✅ **29.122 — z**')).toEqual(['29.121']);
  expect(bulletsOf('<!-- wtg-part2-model T4 bullet -->\n- a bullet\n<!-- wtg-part2-model T5 bullet -->', 4)).toHaveLength(1);
  expect(bulletsOf('<!-- wtg-part2-model T4 bullet -->\n<!-- wtg-part2-model T5 bullet -->', 4)).toHaveLength(0);
  expect(pathsIn('see `apps/server/src/nowhere/ghost.ts:12` and `README` and `a/{b,c}.ts`')).toEqual(['apps/server/src/nowhere/ghost.ts']);
  expect(existsSync(join(ROOT, 'apps/server/src/nowhere/ghost.ts'))).toBe(false);
  expect(unverifiedBullets('- ? **x** (unverified)\n- ✅ **y**')).toEqual(['- ? **x** (unverified)']); // the planted `?` bullet
  expect(part2CaseIds('- ✅ **29.121 — x**\n- 🧪 **29.166 — y**\n- ✅ **29.050 — z**')).toEqual(['29.121', '29.166']);

  // Preconditions: the real inputs are the real ones. Without them a wrong path, a renamed heading or a reformatted
  // case line makes `openPart2Cases` and the `?` / dead-path checks pass on nothing.
  expect(sec.startsWith('\n## 26.')).toBe(true);
  const present = new Set(part2CaseIds(cases));
  expect(PART2_IDS.filter((id) => !present.has(id))).toEqual([]); // every Part 2 id has a line (a later part may use 29.171-29.179)
  expect(openPart2Cases(cases)).toEqual([]);
  for (let n = 1; n <= 19; n++) expect(bulletsOf(sec, n).length, `T${n} has no Features §26 bullet`).toBeGreaterThan(0);
  expect(unverifiedBullets(sec)).toEqual([]);
  const dead = Array.from({ length: 19 }, (_, i) => bulletsOf(sec, i + 1)).flat().flatMap(pathsIn).filter((p) => !existsSync(join(ROOT, p)));
  expect(dead).toEqual([]);
});
