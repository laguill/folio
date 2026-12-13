# Proposal

## Why

Folio's product promise is writing feel. The owner decided the latency that counts is perceived, the
pointer sample to the pixels on screen, and fixed two mandatory budgets: perceived p95 at or under
40 ms and draw p95 strictly under 30 ms at 3840x2160, with at most 1% dropped frames (ADR 0003). The
shell is Tauri 2, whose Linux webview is WebKitGTK, a known risk for a 4K canvas. Nothing in the repo
can measure that today, so the risk is unquantified and every canvas decision rests on opinion.

## What Changes

- Add a reproducible measurement protocol in `docs/perf.md`: fixed scenario, reference hardware,
  3840x2160, the perceived and draw definitions, p50/p95 and dropped-frame accounting, both budgets,
  and the rules that invalidate a run.
- Add a measurement toolchain: a browser-side recorder that emits a versioned JSON trace, and a Rust
  analyzer that validates the trace and prints the statistics and the verdict against both budgets.
- Record the two budgets in `docs/adr/0003-latency-budgets.md` and amend the performance section of the
  constitution so pointer-to-paint means perceived.
- Keep traces and their analysis versioned so two runs are comparable months apart.
- Record the shell decision in ADR 0002 as accepted: Tauri 2, with an explicit reopening condition
  tied to the spike result.

Not in this change: the Tauri 2 ink page and the recorded spike numbers (F1.2), and the canvas
surface itself (P2). They depend on this protocol and stay unchecked in `tasks.md`.

## Capabilities

### New Capabilities

- `latency-measurement`: produces comparable pointer-to-paint measurements and a pass/fail verdict
  against the constitution's thresholds, for any shell that implements the recorder contract.

### Modified Capabilities

None.

## Impact

- New crate `crates/folio-perf` (UI-agnostic, std + serde only), added to the workspace.
- New `perf/` directory: recorder page, trace fixtures, recorded results.
- New `docs/perf.md` and `docs/adr/0002-shell-tauri.md`; `docs/adr/0003-latency-budgets.md` records the
  two budgets and amends the constitution; ADR 0001 and the README stop presenting the shell as
  undecided.
- No change to `folio-core`, no new runtime dependency, no hosted service.
