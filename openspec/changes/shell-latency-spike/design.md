# Design

## Context

The constitution fixes the gate (p95 < 30 ms, <= 1% dropped frames at 3840x2160 on a Lenovo X1 with
Intel UHD), and ADR 0001 deferred the shell to a spike. The owner has since decided the shell is
Tauri 2, so the spike now measures Tauri against the gate instead of comparing it with Electron.

Two constraints shape the toolchain:

- The repo already gates on `cargo fmt`, `cargo clippy`, `cargo nextest`, `cargo deny`, `pnpm lint`,
  `pnpm test` and `pnpm build`. A measurement tool that cannot be tested by those gates would rot.
- The reference machine is a laptop with a stylus, not a CI runner. Any CI-hosted number is
  software-rendered and meaningless for the gate, so the harness must produce real traces on a real
  4K session and must refuse to compare traces taken under other conditions.

`crates/folio-core` must stay UI-agnostic, so no timing or shell code goes there.

## Goals / Non-Goals

**Goals:**

- One definition of pointer-to-paint, one scenario, one statistic method, written down.
- A trace format that carries its own conditions, so a run is self-describing.
- An analyzer that is unit-tested and cross-platform, run by the existing cargo gates.
- A recorder that runs inside any webview, so the same code measures the Tauri 2 spike and any
  replacement shell.

**Non-Goals:**

- Building the Tauri 2 app, the ink surface or any pointer-to-stroke pipeline (F1.2, P2).
- Measuring GPU time, compositor queue depth or device/USB latency.
- Publishing reference numbers before a real 4K run exists.
- Making the gate a CI job; there is no 4K GPU runner.

## Decisions

### Splitting recorder and analyzer

The recorder is a browser-side page (`perf/probe.html` + `perf/probe.js`) that drives the scenario and
emits a JSON trace. The analyzer is a Rust binary (`crates/folio-perf`) that validates the trace and
prints statistics plus verdict.

Rationale: only the webview can timestamp animation frames, and only Rust can be covered by the
existing test gates without a browser in CI. Splitting keeps a versioned contract (the trace schema)
between them, which is also the seam for a future shell.

Alternative rejected: a single Playwright script. It would measure Chromium, not WebKitGTK, and CI
has no browser install, so the numbers would be both off-target and untested.

### Pointer-to-paint definition

Latency is `draw_us - input_us`, where `input_us` is when the sample becomes available to the app and
`draw_us` is the timestamp of the animation frame whose callback draws that sample, that is the moment
the frame is submitted to the compositor. The analyzer always prints the presented value (draw plus one
refresh interval) and gates the draw value by default; `--present` gates the presented value instead.

Rationale: WebKitGTK exposes no reliable presentation feedback, so inventing a precise presentation
number would be dishonest. A mandatory extra frame at 60 Hz would also make a 30 ms gate unreachable
even for a perfect app: the frame wait alone eats 16.7 ms. Gating submission and publishing the
one-frame presentation cost separately keeps the number reproducible and the reading honest.

### Percentiles

Nearest-rank percentiles on the sorted sample set: rank `ceil(p/100 * n)`, clamped to `[1, n]`.

Rationale: unambiguous, no interpolation, reproducible by hand from a trace. p95 of 2000 samples is
the 1900th value.

### Dropped frames

From frame counters recorded by the recorder: `100 * (expected - painted) / expected`, where
`expected` is the number of refresh intervals the run covered. A frame is counted as painted when the
animation frame callback ran and drew the pending samples.

Rationale: counting animation frames is what the constitution means by dropped frames; counting
samples above the budget would conflate input rate with missed frames. The sample-level check remains
visible through p95.

### Rejection over reconciliation

A trace with the wrong schema, resolution, sample count, refresh rate or impossible timestamps is
rejected with a named reason and a non-zero exit code. Synthetic traces print statistics but never a
verdict.

Rationale: a measurement harness that quietly normalizes its inputs produces numbers nobody can
defend. `perf/fixtures/` keeps synthetic traces for analyzer tests only, and the trace itself carries
`host.synthetic: true`.

### Trace timestamps are integer microseconds

Samples store `input_us` and `draw_us` as `u64` microseconds, not floats. Statistics are computed in
milliseconds as `f64` from those integers.

Rationale: a float millisecond round-trip through JSON changes the last digit, which makes a trace
diff noisy and an equality check flaky. Integer microseconds make the trace deterministic, diffable and
portable, with more precision than any measurement needs.

### Fixtures and results

Analyzer tests build traces in memory. `perf/results/` holds real recorded traces as they are produced
by F1.2, one JSON per run, named `<date>-<host>-<shell>.json`; it stays empty until then.

## Risks / Trade-offs

- The fixed presentation offset can hide a real compositor stall of one frame. Mitigated by the
  dropped-frame count, which is independent of the offset.
- A synthetic pointer stream excludes device and digitiser latency. The protocol states this, and the
  spike records the same way on both shells so the comparison stays fair.
- Device pixel ratio other than 1 (desktop scaling) changes the pixel count actually painted; the
  protocol requires 100% scaling and the analyzer reports the recorded ratio instead of guessing.
- The recorder is a standalone page, not the app, so a future shell integration must keep emitting
  the same trace schema; the schema version is the guard.
