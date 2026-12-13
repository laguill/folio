# ADR 0003: Two latency budgets, perceived and draw

Status: accepted. Owner decision. Amends the performance section of `docs/constitution.md` and the
reopening condition of ADR 0002.

## Context

An earlier revision of the shell-latency spike defined pointer-to-paint as the animation frame submitted
to the compositor, and gated that draw value at p95 < 30 ms. Presentation was printed as a diagnostic one
refresh interval later, behind an optional `--present` flag.

That convention gates the wrong number. Folio's promise is writing feel, and a stroke is judged by what
the user sees, not by what the app hands to the compositor. Gating submission lets a run pass at 25 ms
draw while the pixels arrive at 41.7 ms, which is outside the product threshold in `docs/prd.md`. The
`--present` flag made the honest number optional, so a result could cite either reading.

The product threshold is not negotiable in this ADR: the PRD states that perceived latency cannot
exceed 40 ms, beyond which a stroke no longer seems to follow the tip. The existing 30 ms number is
also kept, because it is the engineering gate that keeps the webview accountable.

## Decision

Two budgets, both recorded on every run, both mandatory:

| Budget | Statistic | Limit | Kind |
|---|---|---|---|
| Product, perceived | p95 | `<= 40 ms` | reference measurement and product gate |
| Internal, draw | p95 | `< 30 ms` | engineering gate and diagnostic |

One run passes only when both hold, and when dropped frames stay at or under 1%. A failure on either
budget fails the run. No option may hide the perceived value: it is the product gate, not a diagnostic.

### What perceived means

Perceived pointer-to-paint is the time from the stylus touching the glass to the pixels of the stroke
appearing on screen.

No software observes that moment. Neither WebKitGTK nor WebView2 exposes reliable per-frame presentation
feedback, and the compositor's output is only visible on the panel, so the protocol films the screen and
the stylus with a camera and counts the frames between contact and first ink. The dropped-frame
percentage and the internal draw budget remain separate guards, the latter keeping one refresh of
headroom inside the product budget.

The method is written down in `docs/perf.md`. Because it is manual, a run is valid only under the
recorded conditions, and a value within one frame of a limit is re-run at a higher capture rate.

### Why 40 ms

- It is the product limit written in the PRD, calibrated on the owner's sensation against paper and
  frozen: beyond 40 ms, the stroke stops following the tip.
- At 60 Hz it is about 2.4 frames, so a correct app has room for the compositor's frame plus a slow
  frame without failing the product.
- Paired with the 30 ms draw budget, it leaves one refresh interval of headroom between the number the
  app controls and the number the user feels. A run that submits at 30 ms cannot reach the product
  budget, so the engineering gate stays meaningful.

The two numbers are deliberately different: 40 ms is what the user tolerates, 30 ms is what the app is
allowed to spend before the compositor sees the frame.

## Consequences

- `docs/constitution.md` now defines pointer-to-paint as perceived, sets the product budget at 40 ms,
  and keeps the draw budget at 30 ms as the internal gate. Both are mandatory.
- `docs/perf.md` is the protocol: perceived is filmed with the tablet, draw is read from the ink page's
  frame log, and both are mandatory. The `--present` flag and the "draw by default" convention are gone.
- No measurement tooling ships before an ink page exists; the frame log that supplies the draw value is
  built with that page in F1.2, and the protocol stays documentation until then.
- A result is cited with both percentiles, never one alone, in the results table of `docs/perf.md`.

### If F1.2 misses one of the two

F1.2 runs the filmed protocol on the reference X1 at 3840x2160 with the XP-Pen and records the result in
the table.

- **Perceived p95 above 40 ms, or more than 1% dropped frames:** the product promise fails. ADR 0002 is
  reopened, the alternatives are measured with the same protocol, and a new ADR records the outcome.
- **Draw p95 at or above 30 ms, with perceived p95 at or under 40 ms:** the user may not feel it, but
  the internal gate is missed. That is still a failure of the change: the shell has no headroom left,
  the next canvas feature pushes it over the product budget, and ADR 0002 is reopened on the same
  terms.
- **Both budgets met:** ADR 0002 is confirmed and the spike closes.

In every case: no gate tuning, no scenario change, no simulated or non-reference machine number
reported as a result. A regression measured later reopens the decision under the same rule.
