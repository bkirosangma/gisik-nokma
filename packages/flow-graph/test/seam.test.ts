// @vitest-environment node
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const PKG = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ELK = /^elkjs(\/|$)/;
const APP = /^@gisik-nokma\/(domain|app-core|server|web)(\/|$)/;
/** The ONE production file that may name elkjs (spec §9.2), and the test-side engine that runs it in process. */
const ELK_ALLOWED = [join(PKG, 'src', 'layout', 'elk.ts'), join(PKG, 'test', 'engine', 'inprocess.ts')];

/** The PROGRAM's files (from tsconfig.typecheck.json), not a directory walk: what tsc compiles is what is checked. */
function programFiles(): { files: string[]; options: ts.CompilerOptions } {
  const config = ts.readConfigFile(join(PKG, 'tsconfig.typecheck.json'), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, PKG);
  return { files: parsed.fileNames, options: parsed.options };
}

/**
 * Every import the TypeScript pre-processor sees (static, `export … from`, side-effect `import 'x'`, dynamic `import('x')`,
 * `require`), RESOLVED with the program's options. A regex walker misses side-effect imports (the Knowledge Graph's lesson).
 */
export function importsMatching(files: readonly string[], options: ts.CompilerOptions, pattern: RegExp): string[] {
  const host = ts.createCompilerHost(options);
  const hits: string[] = [];
  for (const file of files) {
    const info = ts.preProcessFile(readFileSync(file, 'utf8'), true, true);
    for (const imported of info.importedFiles) {
      const resolved = ts.resolveModuleName(imported.fileName, file, options, host).resolvedModule;
      const name = resolved?.packageId?.name ?? imported.fileName;
      if (pattern.test(name) || pattern.test(imported.fileName)) hits.push(`${relative(PKG, file)} → ${imported.fileName}`);
    }
  }
  return hits;
}

describe('the package seams', () => {
  it('29.230 no file but src/layout/elk.ts (and the test-side engine) imports elkjs; control: the detector sees elk.ts\'s import', () => {
    const { files, options } = programFiles();
    const outside = files.filter((file) => !ELK_ALLOWED.includes(file));
    expect(importsMatching(outside, options, ELK)).toEqual([]);
    // control: the same detector over the allowed files reports elkjs, so an empty answer above is evidence. EACH allowed file is
    // named: `inprocess.ts` alone would satisfy a bare '→ elkjs', and then elk.ts's import is not shown to be seen.
    const allowed = importsMatching(files.filter((file) => ELK_ALLOWED.includes(file)), options, ELK).join('\n');
    expect(allowed).toContain('src/layout/elk.ts → elkjs/lib/elk-api.js');
    expect(allowed).toContain('test/engine/inprocess.ts → elkjs/lib/elk.bundled.js');
  });

  it('29.230 a side-effect import and a dynamic import are caught; control: a relative import is not', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fg-seam-'));
    writeFileSync(join(dir, 'bad.ts'), "import 'elkjs/lib/elk.bundled.js';\nexport const later = () => import('elkjs');\n");
    writeFileSync(join(dir, 'ok.ts'), "import './bad.js';\nexport {};\n");
    const { options } = programFiles();
    // both specifiers, by name: a count of 2 would also pass a detector that reports one import twice
    expect(importsMatching([join(dir, 'bad.ts')], options, ELK).map((hit) => hit.split(' → ')[1])).toEqual(['elkjs/lib/elk.bundled.js', 'elkjs']);
    expect(importsMatching([join(dir, 'ok.ts')], options, ELK)).toEqual([]);
  });

  it('29.231 the package draws any labelled graph: nothing in it imports the domain, app-core, the server or the web app; control: the detector matches those names', () => {
    const { files, options } = programFiles();
    // precondition: the program holds the sources (an empty program would make the next leg pass on nothing)
    expect(files).toContain(join(PKG, 'src', 'layout', 'layout.ts'));
    expect(importsMatching(files, options, APP)).toEqual([]);
    const dir = mkdtempSync(join(tmpdir(), 'fg-seam-'));
    writeFileSync(join(dir, 'bad.ts'), "import '@gisik-nokma/domain';\nexport {};\n");
    expect(importsMatching([join(dir, 'bad.ts')], options, APP)).toHaveLength(1);
  });
});
