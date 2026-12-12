# flow-graph-browser

Real-browser harness for the time and flow surfaces of the Workflow and Timeline graphs (spec `docs/superpowers/specs/2026-10-03-workflow-timeline-graphs-design.md`, Part 1). Private; never published. Same shape as `packages/knowledge-graph-browser`: a Vite page per scene, Playwright driving Chromium against the BUILT `@gisik-nokma/app-core`, `@gisik-nokma/viewport`, `@gisik-nokma/flow-graph` and `@gisik-nokma/ui`.

Port `FG_PW_PORT`, else **3192**; the gate uses 3292 and `ctl run-tests` a free port (`scripts/ctl/README.md`, "Playwright ports"). Never 3190 (G-9's harness), 3191 (the Knowledge Graph's) or 3001 (the dev stack).

## Run

```bash
pnpm turbo run build --filter=@gisik-nokma/flow-graph-browser^...   # the harness reads dist, never src
/Users/kiro/my_projects/gisik-nokma-lanes/slot-run.sh fgb -- pnpm --filter @gisik-nokma/flow-graph-browser test
```

Headless Chromium composites in software. A headless number is a **floor and never the bar**: the bars (spec section 13) are read from `FG_HEADED=1` runs on the owner's machine and from a real phone. A report quotes a headless run as `LOCAL, headless` and never as a pass.

```bash
FG_HEADED=1 pnpm --filter @gisik-nokma/flow-graph-browser test          # real window, GPU compositing
pnpm --filter @gisik-nokma/flow-graph-browser exec vite --host            # then open on the phone:
#   http://<lan-ip>:3192/stress.html?scene=time&n=600&auto=1
#   http://<lan-ip>:3192/stress.html?scene=view&n=2000&auto=1
#   http://<lan-ip>:3192/timeline-stress.html?scene=phone        (tap Run; Part 4 T2, case 29.302)
```

A page run posts its record to `/__results`, which appends a line to `test-results/stress.jsonl` (ignored by the root `.gitignore` on every branch; Playwright keeps its own output in `test-results/pw/`, so a test run does not clear the records) after `parseResult` accepts it. `harness/bars.ts` holds the section 13 bars as data; `judge(record)` lists the reasons a record misses its bar.

## Scenes

| Page | What it mounts |
|---|---|
| `stress.html?scene=time&n=` | n absolutely placed bars in a native scroller (the Home Timeline shape) |
| `stress.html?scene=flow&n=` | n nodes and about 1.3 edges each under one transformed layer (the Workflow and Timeline graph shape) |
| `stress.html?scene=view&n=` | the product's own `TimelineView` at n dated tickets |
| `timeline-stress.html?scene=desktop\|phone` | the Home-shaped Timeline graph scene (10,000 bars on desktop, 11,000 on the phone) in the product's scroller, `attachDriver` and `TimelinePainter`; `window.__tlg.run(mode)` pans 10 viewports and answers fps, worst frame, mounted bars and short frames (`tests/timeline-stress.spec.ts`, cases 29.300–29.302); added by Part 4 T2 |
| `timeline.html?n=&span=&h=&theme=&style=&above=` | the product's `TimelineView` over `n` synthetic tickets spread over `span` days, in a flex-column host `h` tall (default `70vh`) under an `above` px block (where the project page has its filters; none by default), today fixed at 2026-10-02; `window.__opened` holds the last opened ticket id. For the behaviour specs (`tests/timeline*.spec.ts`); added by Part 1 T10 |
| `elk-bars.html` | ELK in a Web Worker laying out the mockup flow and 60, 150 / 200 and 300 / 400 node flows, 30 runs each, with a live long-task observer; `?phone=1` runs the 13 and 60 node rows and prints a plain `<pre>` JSON to read off the device. `tests/elk-bars.spec.ts` checks the record's shape only (a headless floor); the Workflow graph's section 13 layout bars are recorded from the owner's GPU run and the real phone (case 29.233; added by Part 3 T1) |
| `flow-pan.html?n=` | the product's `FlowStage` under the real `CameraAdapter`, fitted, on a synthetic flow of `n` nodes (13 is the mockup, 300 desktop, 100 phone), panned for three seconds; `window.__flowPan` holds the frame record and how many ticks really moved the layer. `&still=1&select=<id>&theme=light\|dark` draws the approved mockup's scene with one node selected and does not pan (the comparison page for `wtg-preview/Main.png`). `tests/flow-pan.spec.ts` checks the record's shape headless; `BARS.flow` is judged on the owner's `FG_HEADED=1` run and on the real phone (case 29.254; added by Part 3 T5) |
| `timeline-geometry.html` | the product's `TimelineView` over a fixed seed (a keyless one-day draft row, keyed one-day bars), for the layout case 29.089 (`tests/timeline.spec.ts`); added by the ERRATA E11 follow-up, moved off `timeline.html` by Part 1 T10 |
| `camera.html` | a `CameraAdapter` over a transformed layer (`tests/camera.spec.ts`); added by Part 1 T7 |

## Records

Headless numbers are a floor (LOCAL, Chromium 151 headless, Apple M2 Pro, macOS 26.5); the bars are read from a headed desktop and the owner's phone, which are pending (cases 29.016, 29.118: the owner's commands are on those lines).

| Case | Scene | Device | fps | worst frame | p95 | click to settle | mounted |
|---|---|---|---|---|---|---|---|
| 29.016 (before the lift, commit `14c47cec6`, load1 4.6-4.8) | `view`, 2,000 tickets | headless desktop, median of 3 | 120 | 10.4 ms | 9.9 ms | 33.7 ms (Later) | 183 bars |
| 29.118 (after the lift, tip `33e81e634`, load1 3.5-4.1) | `view`, 2,000 tickets | headless desktop, median of 3 | 118 | 25.8 ms | 9.4 ms | 14.8 ms (Today) | 400 bars |
| 29.016 and 29.118, headed desktop | `view`, 2,000 tickets | pending: the owner | | | | | |
| 29.016 and 29.118, phone | `view`, 2,000 tickets | pending: the owner | | | | | |

The 25.8 ms worst frame in the 29.118 row is the continuous view's band refresh (one React commit of about 120 mounted and 120 dropped bars, 22-28 ms traced), seen only under CPU contention: three runs at load1 about 5 gave worst 10.4 ms, and a 4x throttle gives about 82 ms with or without `startTransition`. Mounting the band incrementally is the case-preserving cut and is the owner's decision (29.043 pins the band's width and trigger). See case 29.118.
