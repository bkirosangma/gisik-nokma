import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The repository's `packages/ui/src/ui.css`, found by walking up from this file. */
export function uiCss(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let up = 0; up < 12; up += 1) {
    const candidate = join(dir, 'packages', 'ui', 'src', 'ui.css');
    if (existsSync(candidate)) return readFileSync(candidate, 'utf8');
    dir = dirname(dir);
  }
  throw new Error('packages/ui/src/ui.css was not found above this test');
}

export type CssRule = { selectors: string[]; body: string };

/** Every `selector { declarations }` in the sheet, at any depth (an `@media` prelude is not a rule). Comments are dropped first. */
export function cssRules(css: string): CssRule[] {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: CssRule[] = [];
  for (const match of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const prelude = match[1]!.trim();
    if (prelude.startsWith('@')) continue;
    rules.push({ selectors: prelude.split(',').map((s) => s.trim()), body: match[2]!.trim() });
  }
  return rules;
}
