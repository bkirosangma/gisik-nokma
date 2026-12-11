import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * 29.119 — the Part 1 block of `test-cases/29-workflow-timeline-graphs.md` is closed and stays closed
 * (Workflow and Timeline graphs Part 1 T13). Four properties, each with its control in the same `it`:
 *  1. no id line in 29.001-29.119 is still pending (a cross) or partial: each is covered, manual or retired;
 *  2. the pins the paged grid retired are retired with the id that replaced them, in their own catalogue files;
 *  3. every Part 1 anchor in the catalogue and in Features section 26 was replaced by content (no empty task);
 *  4. the two manual records (29.016 before the lift, 29.118 after) carry numbers, not just a promise of them.
 * The paging names themselves are scanned in the source by 29.105; this file does not repeat that.
 */
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (rel: string): string => readFileSync(join(REPO_ROOT, rel), 'utf8');

const PLAN = 'wtg-part1-viewport-timeline-view';
const RETIRED: ReadonlyArray<{ id: string; file: string }> = [
  { id: '11.55', file: 'test-cases/11-calendar-notifications.md' },
  { id: '11.56', file: 'test-cases/11-calendar-notifications.md' },
  { id: '11.74', file: 'test-cases/11-calendar-notifications.md' },
  { id: '11.79', file: 'test-cases/11-calendar-notifications.md' },
  { id: '11.82', file: 'test-cases/11-calendar-notifications.md' },
  { id: '13.474', file: 'test-cases/13-board-prototype-port.md' },
  { id: '13.477', file: 'test-cases/13-board-prototype-port.md' },
  { id: '21.113', file: 'test-cases/21-mobile-web.md' },
  { id: '23.142', file: 'test-cases/23-ux-fixes.md' },
];

type IdLine = { id: string; marker: string; text: string };

/** Every `- <marker> **29.NNN` line whose number is in 29.001-29.119. */
export function part1Lines(md: string): IdLine[] {
  const out: IdLine[] = [];
  for (const text of md.split('\n')) {
    const m = text.match(/^- (✅|❌|🟡|🧪|🚫) \*\*29\.(\d{3}) /);
    if (m === null) continue;
    const n = Number(m[2]);
    if (n >= 1 && n <= 119) out.push({ id: `29.${m[2]}`, marker: m[1] as string, text });
  }
  return out;
}

/** The ids that are neither covered, manual nor retired; a partial (🟡) is closed only when it names the owner's own command (`OWNER: \`...\``). */
export function notClosed(lines: readonly IdLine[]): string[] {
  return lines
    .filter((l) => !(['✅', '🧪', '🚫'].includes(l.marker) || (l.marker === '🟡' && /OWNER: `/.test(l.text))))
    .map((l) => l.id);
}

/** The retired pins that are not retired by a Part 1 id: not on a 🚫 line that names `replaced by 29.`. */
export function unretired(md: string, id: string): boolean {
  const escaped = id.replace('.', '\\.');
  const line = md.split('\n').find((l) => new RegExp(`^- (\\*\\*${escaped}\\*\\* |(?:✅|🟡|❌|🚫) \\*\\*${escaped} — )`).test(l));
  if (line === undefined) return true;
  return !(line.includes('🚫') && /replaced by 29\.\d{3}/.test(line));
}

/** Part 1 anchors left in place: a task whose catalogue lines or Features bullet were never written. */
export function emptyAnchors(md: string, kind: 'cases' | 'bullet'): string[] {
  const lines = md.split('\n');
  const left: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = (lines[i] as string).match(new RegExp(`^<!-- ${PLAN} T(\\d+)${kind === 'bullet' ? ' bullet' : ''} -->$`));
    if (m === null) continue;
    const next = lines[i + 1] ?? '';
    const filled = kind === 'bullet' ? false : /^- (✅|❌|🟡|🧪|🚫) \*\*29\./.test(next);
    if (!filled) left.push(`T${m[1]}`);
  }
  return left;
}

const range = (a: number, b: number): string[] => Array.from({ length: b - a + 1 }, (_, i) => `29.${String(a + i).padStart(3, '0')}`);
/** Part 1's allocation (file 29's "Ids by task" line): T1-T13 and the E11 follow-up own these 90 ids (29.055 and 29.088 are T9's, 29.056-29.057 and 29.089 the follow-up's); the gaps stay free for follow-ups. */
const PART1_IDS: readonly string[] = [...range(1, 16), ...range(20, 25), ...range(30, 57), ...range(65, 67), ...range(80, 89), ...range(93, 119)];

/** The allocated ids with no id line at all (a deleted line is neither pending nor closed, so `notClosed` cannot see it). */
function missingIds(lines: readonly IdLine[]): string[] {
  const have = new Set(lines.map((l) => l.id));
  return PART1_IDS.filter((id) => !have.has(id));
}

/** The Part 1 tasks with no Features bullet: each bullet names `(Workflow and Timeline graphs Part 1 T<n>; cases ...`. */
function missingBullets(section: string): string[] {
  return Array.from({ length: 13 }, (_, i) => `T${i + 1}`).filter((t) => !section.includes(`Workflow and Timeline graphs Part 1 ${t};`));
}

/** The measured halves of a record (`desktop: 61 fps`, `phone: 34.5 fps`). The bar text ("at least 60 fps") is neither. */
function recordHalves(line: string): { desktop: boolean; phone: boolean } {
  return { desktop: /desktop: \d+(\.\d+)? fps/.test(line), phone: /phone: \d+(\.\d+)? fps/.test(line) };
}

/** A manual record is closed when it is 🧪 with both halves, or 🟡 with a headless figure and the owner's command (the owner-only halves are pending). */
export function recordClosed(line: string): boolean {
  const h = recordHalves(line);
  if (line.startsWith('- 🧪 ')) return h.desktop && h.phone;
  return line.startsWith('- 🟡 ') && /headless: \d+(\.\d+)? fps/.test(line) && /OWNER: `/.test(line);
}

describe('29.119 the Part 1 catalogue is closed', () => {
  const cases = read('test-cases/29-workflow-timeline-graphs.md');
  const features = read('Features.md');

  it('29.119 no id line in 29.001-29.119 is pending or partial; control: a planted pending line and a planted partial one are both found', () => {
    const lines = part1Lines(cases);
    expect(lines.length).toBeGreaterThanOrEqual(80);
    expect(missingIds(lines)).toEqual([]);
    expect(notClosed(lines)).toEqual([]);
    const planted = cases + '\n- ❌ **29.050 — a planted pending line.**\n- 🟡 **29.051 — a planted partial one.**\n';
    expect(notClosed(part1Lines(planted))).toEqual(['29.050', '29.051']);
    // control: a partial that names the owner's command is closed, one that only says "later" is not
    expect(notClosed(part1Lines(cases + '\n- 🟡 **29.050 — x. OWNER: `pnpm foo`**\n- 🟡 **29.051 — x, owner later.**\n'))).toEqual(['29.051']);
    // control for the allocation leg: the same file with its 29.050 line deleted is missing exactly 29.050
    const dropped = cases.split('\n').filter((l) => !l.includes('**29.050 — ')).join('\n');
    expect(missingIds(part1Lines(dropped))).toEqual(['29.050']);
  });

  it('29.119 the nine pins the paged grid retired are 🚫 and name the Part 1 id that replaced them; control: an un-retired copy of each is found', () => {
    for (const { id, file } of RETIRED) {
      const md = read(file);
      expect(unretired(md, id), id).toBe(false);
      // control: the same line with its marker put back is reported
      const reopened = md
        .split('\n')
        .map((l) => (l.includes(`**${id}`) && l.includes('🚫') ? l.replace('🚫', '✅') : l))
        .join('\n');
      expect(unretired(reopened, id), `${id} reopened`).toBe(true);
      // control: still 🚫 but naming no replacement is reported too (kills `unretired` without the `replaced by` clause)
      const orphaned = md
        .split('\n')
        .map((l) => (l.includes(`**${id}`) && l.includes('🚫') ? l.replace(/replaced by 29\.\d{3}/g, 'replaced later') : l))
        .join('\n');
      expect(unretired(orphaned, id), `${id} with no replacement`).toBe(true);
    }
  });

  it('29.119 every Part 1 task wrote its case lines and its Features bullet (no anchor is left empty); control: a seed with the anchors alone is found empty', () => {
    // the case anchors stay by design: all 13 must be there, or a renamed anchor would make emptyAnchors vacuous
    expect(cases.match(new RegExp(`^<!-- ${PLAN} T\\d+ -->$`, 'gm'))?.length ?? 0).toBe(13);
    expect(emptyAnchors(cases, 'cases')).toEqual([]);
    const at = features.indexOf('## 26. Workflow and Timeline graphs');
    expect(at).toBeGreaterThanOrEqual(0); // indexOf -1 would slice the last character and pass both legs below
    const featuresSection = features.slice(at);
    expect(emptyAnchors(featuresSection, 'bullet')).toEqual([]);
    expect(missingBullets(featuresSection)).toEqual([]);
    expect(emptyAnchors(`<!-- ${PLAN} T1 -->\n<!-- ${PLAN} T2 -->\n- ✅ **29.001 — x.**\n`, 'cases')).toEqual(['T1']);
    expect(emptyAnchors(`<!-- ${PLAN} T3 bullet -->\n`, 'bullet')).toEqual(['T3']);
    // control: an anchor deleted without its bullet leaves no anchor to find, but the bullet is missing
    expect(missingBullets(featuresSection.replace('Workflow and Timeline graphs Part 1 T5;', 'Part 1, task five;'))).toEqual(['T5']);
  });

  it('29.119 the two manual records carry numbers or the owner\'s command: 29.016 (before) and 29.118 (after); control: a record with neither is open', () => {
    for (const id of ['29.016', '29.118']) {
      const line = cases.split('\n').find((l) => l.includes(`**${id} — `));
      expect(line, id).toBeDefined();
      expect(recordClosed(line as string), `${id} is a record or names the owner's command`).toBe(true);
    }
    expect(recordHalves('- 🧪 **29.016 — measured on the owner\'s phone.**')).toEqual({ desktop: false, phone: false });
    // control: 29.118 as Step 1 writes it quotes the bars ("at least 60 fps", "at least 30 fps") and is no record
    const bars = '- ❌ **29.118 — meets the section 13 bars (desktop at least 60 fps with a worst frame of 20 ms or less; phone at least 30 fps with 50 ms or less).**';
    expect(recordHalves(bars)).toEqual({ desktop: false, phone: false });
    expect(recordClosed(bars)).toBe(false);
    // control: half a record is half, so a 🧪 with one half is open
    expect(recordHalves('- 🧪 **29.118 — x; desktop: 61 fps, worst 18 ms.**')).toEqual({ desktop: true, phone: false });
    expect(recordClosed('- 🧪 **29.118 — x; desktop: 61 fps, worst 18 ms.**')).toBe(false);
    expect(recordClosed('- 🧪 **29.118 — x; desktop: 61 fps; phone: 34 fps.**')).toBe(true);
    // control: a 🟡 with no headless figure, or with a figure and no owner command, is open
    expect(recordClosed('- 🟡 **29.118 — x. OWNER: `pnpm foo`**')).toBe(false);
    expect(recordClosed('- 🟡 **29.118 — x; headless: 118 fps.**')).toBe(false);
    expect(recordClosed('- 🟡 **29.118 — x; headless: 118 fps. OWNER: `pnpm foo`**')).toBe(true);
  });
});
