import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';

/**
 * Testing Library auto-registers its cleanup only when a global `afterEach`
 * exists, which Vitest provides only under `globals: true`. This suite imports
 * its hooks explicitly, so the unmount has to be wired by hand — without it,
 * every render leaks into the next test and `getByRole` starts finding the
 * previous test's DOM (observed: "Found multiple elements with the role
 * 'button' and name 'Plain'").
 */
afterEach(cleanup);

/** `waitFor` / `findBy*` wait for a condition, not for a clock: Testing Library's 1000 ms default is a ceiling on how slow a machine may be, and a
 * shared CI runner (several times slower than a laptop) blew through it on the first draw. 10 s is generous and costs nothing when the
 * condition holds (it polls and returns at once); a test that is truly broken still fails, only later. Under the per-test 20 s `testTimeout`. */
configure({ asyncUtilTimeout: 10_000 });

/** jsdom has no `matchMedia`; `watchTheme` listens on one (`src/theme/read-palette.ts`). The engine files run under
 * `@vitest-environment node`, where there is no `window` at all. */
if (typeof window !== 'undefined') window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
