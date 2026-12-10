import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * 13.1734-13.1736 — task/infra-pin-pg16-client. `node:22-alpine` moved to Alpine 3.25 (only postgresql17+-client) and
 * `ubuntu-latest` to 26.04 (no postgresql-client-16): the release PR's CI and every production deploy broke. The
 * client major must stay 16 (the server is PG16; a v17 pg_dump writes `SET transaction_timeout`, which PG16 rejects).
 */
const ROOT = resolve(import.meta.dirname, '../../../..');
const read = (rel: string): string => readFileSync(resolve(ROOT, rel), 'utf8');
const fromLines = (rel: string): string[] => read(rel).split('\n').filter((l) => /^FROM\s+node:/.test(l));

describe('pg_dump client pin', () => {
  for (const file of ['apps/server/Dockerfile', 'apps/server/Dockerfile.dev']) {
    it(`13.1734 every node FROM in ${file} names an explicit Alpine minor`, () => {
      const lines = fromLines(file);
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) expect(l).toMatch(/^FROM\s+node:22-alpine3\.\d+\s+AS\s+\w+/);
    });
  }

  it('13.1735 the server images install postgresql16-client', () => {
    expect(read('apps/server/Dockerfile')).toMatch(/^RUN apk add --no-cache postgresql16-client$/m);
    expect(read('apps/server/Dockerfile.dev')).toMatch(/^RUN apk add --no-cache postgresql16-client$/m);
  });

  it('13.1736 the CI job installing postgresql-client-16 does not run on ubuntu-latest', () => {
    const wf = parse(read('.github/workflows/ci.yml')) as {
      jobs: Record<string, { 'runs-on': string; steps?: { run?: string }[] }>;
    };
    const jobs = Object.entries(wf.jobs).filter(([, j]) =>
      (j.steps ?? []).some((s) => /apt-get install -y postgresql-client-16/.test(s.run ?? '')),
    );
    expect(jobs.length).toBeGreaterThan(0);
    for (const [name, j] of jobs) {
      expect(j['runs-on'], name).toBeTruthy();
      expect(j['runs-on'], name).not.toBe('ubuntu-latest');
    }
  });
});
