# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Measurement protocol (F1.1)

- [x] 1.1 Write the protocol in `docs/perf.md`: scenario, reference hardware, 3840x2160, pointer-to-paint definition, p50/p95, dropped frames, validity rules.
  - Verify: `grep -q "3840x2160" docs/perf.md && grep -q "p95" docs/perf.md && grep -q "Dropped frames" docs/perf.md`
- [x] 1.2 Add `crates/folio-perf` with the trace schema `folio.perf.trace/1`, nearest-rank percentiles, dropped-frame accounting, trace rejection and the gate verdict.
  - Verify: `cargo nextest run -p folio-perf`
- [x] 1.3 Add the recorder `perf/probe.html` and `perf/probe.js`: deterministic 4K scenario, animation-frame timestamps, trace JSON.
  - Verify: `node --check perf/probe.js`
- [x] 1.4 Make the analyzer executable end to end: `synth` writes a synthetic trace, and `analyze` prints its statistics while refusing a verdict on it (covered by the test `synthetic_trace_is_valid_but_has_no_verdict`).
  - Verify: `cargo run -p folio-perf -- synth --out /tmp/folio-synth.json && cargo nextest run -p folio-perf`
- [x] 1.5 Document the analyzer and probe usage in `README.md` and `docs/perf.md`.
  - Verify: `grep -q "folio-perf" README.md && grep -q "perf/results" docs/perf.md`
- [x] 1.6 Record the owner decision in `docs/adr/0003-latency-budgets.md` and amend `docs/constitution.md`: pointer-to-paint means perceived, product budget p95 at or under 40 ms, internal draw budget p95 strictly under 30 ms, both mandatory.
  - Verify: `grep -q "Status: accepted" docs/adr/0003-latency-budgets.md && grep -q "at or under 40 ms" docs/constitution.md && grep -q "strictly under 30 ms" docs/constitution.md`
- [x] 1.7 Gate the analyzer on both budgets, print both values with their limits, and remove the `--present` option.
  - Verify: `cargo nextest run -p folio-perf && ! grep -q -- "--present" crates/folio-perf/src/main.rs docs/perf.md README.md`
- [x] 1.8 Make expected behaviour explicit in the spec delta and `design.md`: perceived is the reference measurement, draw is the diagnostic and internal budget.
  - Verify: `grep -q "Both latency budgets are mandatory" openspec/changes/shell-latency-spike/specs/latency-measurement/spec.md && grep -q "perceived" openspec/changes/shell-latency-spike/design.md`

## 2. Tauri 2 spike (F1.2, not implemented in this change)

- [ ] 2.1 Create the Tauri 2 app with a minimal ink page (one canvased page, no document model), built for Linux and Windows.
  - Verify: `cargo build -p folio-app --release` once the app crate exists, then `pnpm build`
- [ ] 2.2 Run the protocol on the reference X1 at 3840x2160 and commit the trace under `perf/results/`.
  - Verify: `cargo run -p folio-perf -- analyze perf/results/<file>.json`
- [ ] 2.3 Fill the results table in `docs/perf.md` with the recorded numbers and their conditions.
  - Verify: `grep -q "tauri-webkitgtk" docs/perf.md`
- [ ] 2.4 Check the same page on Windows with WebView2 at 3840x2160 and record the second trace.
  - Verify: `cargo run -p folio-perf -- analyze perf/results/<windows-file>.json`

## 3. Shell decision (F1.3)

- [x] 3.1 Write `docs/adr/0002-shell-tauri.md`: accepted, Tauri 2, the WebKitGTK 4K risk, the fallback plan and the reopening condition on the F1.2 gate.
  - Verify: `grep -q "Status: accepted" docs/adr/0002-shell-tauri.md && grep -q "Reopening condition" docs/adr/0002-shell-tauri.md`
- [x] 3.2 Stop presenting the shell as undecided in `docs/adr/0001-stack.md` and `README.md`.
  - Verify: `grep -q "ADR 0002" docs/adr/0001-stack.md && grep -q "Tauri 2" README.md`
- [ ] 3.3 Confirm or reopen the decision once F1.2 has numbers.
  - Verify: `cargo run -p folio-perf -- analyze perf/results/<file>.json` and a verdict of PASS, or a new ADR

## 4. Gates

- [x] 4.1 Rust gates: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo nextest run --workspace`, `cargo deny check`.
  - Verify: the four commands above, in that order
- [x] 4.2 Web gates: `pnpm lint`, `pnpm test`, `pnpm build`.
  - Verify: the three commands above
- [ ] 4.3 OpenSpec validation: `openspec validate shell-latency-spike --strict`
  - Verify: `openspec validate shell-latency-spike --strict`
