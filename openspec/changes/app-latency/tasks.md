# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Measurement in the canvas

- [x] 1.1 Record, for each pointer sample drawn in watch mode, the wait from `event.timeStamp` to the
  `requestAnimationFrame` callback of the frame that presents it.
  - Verify: `grep -q 'requestAnimationFrame(this.measure)' apps/desktop/src/paper.ts`
- [x] 1.2 Print `latency n=… p50=… p95=… max=…` on the stroke watch line, with percentiles computed by a
  pure nearest-rank function.
  - Verify: `pnpm test -- watch`
- [x] 1.3 Keep the measurement out of the normal path: no rAF scheduled when the watch mode is off.
  - Verify: `grep -A3 'private mark' apps/desktop/src/paper.ts | grep -q 'if (!this.watching) return'`

## 2. Gate and records

- [x] 2.1 Record the owner decision in ADR 0004: felt verdict as product gate, app-side p95 `<= 30 ms` as
  engineering gate, 40 ms kept as an unmeasured promise with what it excludes.
  - Verify: `grep -q 'app-side' docs/adr/0004-app-side-latency-gate.md && grep -q '30 ms' docs/adr/0004-app-side-latency-gate.md`
- [x] 2.2 Amend the performance section of the constitution accordingly.
  - Verify: `grep -q 'never quoted as the latency a user feels' docs/constitution.md`
- [x] 2.3 Rewrite `docs/perf.md` around the app-side protocol, its exclusions, the validity rules, and a
  results table with the first run.
  - Verify: `grep -q 'it must never be quoted as perceived latency' docs/perf.md && grep -q '2026-12-13' docs/perf.md`

## 3. Gates

- [x] 3.1 Frontend lint, tests and bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 3.2 Rust workspace still builds and passes, since the change touches no Rust but must not break it.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`
