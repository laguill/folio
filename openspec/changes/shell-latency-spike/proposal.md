# Proposal

## Why

Folio's product promise is writing feel. The owner decided the latency that counts is perceived, the
stylus contact to the pixels on screen, and fixed two mandatory budgets: perceived p95 at or under 40 ms
and draw p95 strictly under 30 ms at 3840x2160, with at most 1% dropped frames (ADR 0003). The shell is
Tauri 2, whose Linux webview is WebKitGTK, a known risk for a 4K canvas. Nothing in the repo measures
that today, so the risk is unquantified and every canvas decision rests on opinion.

## What Changes

- Write a reproducible protocol in `docs/perf.md`: reference conditions, a fixed drawing scenario, the
  filmed contact-to-ink measurement with the owner's XP-Pen, nearest-rank percentiles, both budgets and
  the rules that invalidate a run.
- Record the two budgets in `docs/adr/0003-latency-budgets.md` and amend the performance section of the
  constitution so pointer-to-paint means perceived.
- Record the shell decision in ADR 0002 as accepted: Tauri 2, with an explicit reopening condition tied
  to the spike result.

No measurement tooling ships in this change. No software can observe the frame the compositor displays,
so the protocol is filmed by hand, and an analyzer or a probe built before an ink page exists would
outfit a measurement that cannot happen yet. The first filmed run, the frame log for the draw budget
and the ink page itself belong to F1.2.

## Capabilities

### New Capabilities

- `latency-measurement`: defines the reference conditions, scenario, filmed measurement and pass/fail
  limits for perceived pointer-to-paint.

### Modified Capabilities

None.

## Impact

- New `docs/perf.md` and `docs/adr/0002-shell-tauri.md`; `docs/adr/0003-latency-budgets.md` records the
  two budgets and amends the constitution; ADR 0001 and the README stop presenting the shell as
  undecided.
- Documentation only: no new crate, no `perf/` directory, no runtime dependency, no change to
  `folio-core`, no hosted service.
- The results table in `docs/perf.md` stays empty until F1.2 films a real run.
