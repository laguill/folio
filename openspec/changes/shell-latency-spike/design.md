# Design

## Context

The constitution fixes two budgets (ADR 0003): perceived pointer-to-paint p95 at or under 40 ms, and
draw p95 strictly under 30 ms, with at most 1% dropped frames at 3840x2160 on a Lenovo X1 with Intel
UHD. ADR 0001 deferred the shell to a spike; the owner has since decided the shell is Tauri 2, so the
spike measures Tauri against those budgets instead of comparing it with Electron.

The perceived number is the hard one. Neither WebKitGTK nor WebView2 exposes reliable per-frame
presentation feedback, and no program can see the pixels the compositor puts on screen. The only honest
observer is a camera pointed at the screen while the owner writes with the XP-Pen.

## Goals / Non-Goals

**Goals:**

- One definition of perceived pointer-to-paint, one scenario, one statistic method, written down.
- A protocol the owner can execute with a camera and the tablet, without building software.
- Numbers that two runs months apart can be compared on.

**Non-Goals:**

- Building an analyzer, a probe page or a trace format before an ink page exists.
- Building the Tauri 2 app, the ink surface or any pointer-to-stroke pipeline (F1.2, P2).
- Measuring GPU time, compositor queue depth or device/USB latency separately.
- Publishing reference numbers before a real 4K run exists.

## Decisions

### Perceived latency is filmed

A camera records the screen and the stylus tip in one frame at 240 fps or more. Perceived latency is the
count of frames between the tip touching the glass and ink appearing, divided by the capture rate, so it
includes the display path. At 240 fps one frame is 4.2 ms.

Rationale: the user judges the stroke on the pixels, and only the capture holds both the physical
contact and the displayed result. A value within one frame of a limit is re-run at 480 fps or reported
as borderline, because the count cannot resolve finer than one frame.

Alternative rejected: computing presentation from animation frame timestamps plus one refresh. It
models the compositor instead of observing it, and a stall stays invisible. That was the first design of
this change; its recorder and analyzer are removed with this revision.

### Draw latency is the internal budget

Draw is the sample to the frame submitted to the compositor. A camera cannot see the submission, so the
value is read from the ink page's own frame log, built with that page in F1.2. Both budgets stay
mandatory: draw keeps one refresh of headroom inside the product budget, so an app that spends its whole
30 ms cannot pass on presentation alone.

Alternative rejected: gating draw alone, as the first revision did. It lets a run pass at 25 ms draw
while the pixels arrive at 41.7 ms.

### Two budgets in one verdict

A run passes only when perceived p95 is at or under 40 ms, draw p95 is strictly under 30 ms, and at most
1% of frames were dropped. A failure on either budget fails the run. Percentiles are nearest rank
(`ceil(p/100 * n)`), so a value can be recomputed by hand from the capture.

### Rejection over reconciliation

A run whose conditions differ from the reference is invalid, not normalized: wrong resolution, scaling
or refresh rate, battery power, another application in the foreground, an ambiguous contact or ink
frame, or fewer than 30 strokes. A run that misses a budget is valid and is reported as a failure; only
an uncountable run is discarded.

### No tooling before the page

The protocol is documentation until F1.2. An analyzer, probe or trace format written now would encode
assumptions about a page that does not exist, and the first real measurement would replace it. The only
artefact the protocol needs is the results table in `docs/perf.md`.

## Risks / Trade-offs

- Camera counting resolves one frame (4.2 ms at 240 fps) and depends on a careful operator; the protocol
  requires one fixed capture and re-runs a borderline value.
- The reference machine is the owner's X1 with the XP-Pen, not a CI runner. No CI number can substitute.
- 100% scaling matters: any other ratio changes the pixels painted, so the conditions table rejects it.
- Draw latency depends on the ink page's log, so the internal budget is unmeasured until F1.2 lands.
