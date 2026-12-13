# Latency protocol

Perceived pointer-to-paint is what the user feels: from the stylus touching the glass to the pixels of
the stroke appearing. It is the product budget, **p95 at or under 40 ms** at **3840x2160** on the
reference machine. Draw latency, the sample to the frame submitted to the compositor, is the internal
budget, **p95 strictly under 30 ms**. Dropped frames stay at or under **1%**. ADR 0003 records why.

No software can see the frame the compositor puts on screen, so perceived latency is filmed: a camera
faces the screen and the XP-Pen stylus, and the count is made by hand. Nothing is measured until an ink
page exists; F1.2 films the first row.

## Reference conditions

| Condition | Reference value |
|---|---|
| Machine | Lenovo X1, Intel UHD graphics |
| Display | 3840x2160, 60 Hz, 100% scaling |
| Power and load | plugged in, performance profile, nothing else in the foreground |
| Shell | Tauri 2 (WebKitGTK, WebView2), maximised, one blank page, no devtools |
| Tablet | XP-Pen stylus, calibrated on the reference machine |
| Capture | screen and stylus tip in one frame, 240 fps or more (4.2 ms per frame), fixed exposure and focus |

## Scenario

- One blank page, pen tool, 4 px stroke, 100% zoom.
- Draw the same wide diagonal scribble across the page, top-left to bottom-right, then lift the pen.
- Repeat 30 times at a natural writing speed, without pausing inside a stroke, in one capture.

## Measurement

1. Set the reference conditions, start the capture, then draw the scenario.
2. For each stroke start, mark the contact frame and the first ink frame, count the frames between them
   and divide by the capture rate: one sample per stroke, display latency included, since both events
   share a frame.
3. Sort the 30 samples, read p50 and p95 by nearest rank (`ceil(p/100 * n)`), and keep the capture so
   the count is checkable.
4. Count painted frames during continuous motion, expected frames being duration x 60 Hz; the shortfall
   is the dropped-frame percentage.
5. Read the draw p50 and p95 from the ink page's frame log, built with that page in F1.2; without it the
   internal budget is unmeasured and the run cannot pass.
6. Record with each capture: OS build, WebKitGTK or WebView2 version, GPU driver, and capture rate. A
   run without these is not comparable.

## Budgets

| Budget | Statistic | Limit |
|---|---|---|
| Product, perceived | p95 | `<= 40 ms` |
| Internal, draw | p95 | `< 30 ms` |
| Frames | dropped | `<= 1 %` |

All three are mandatory. The perceived comparison is inclusive because 40 ms is where a stroke stops
following the tip; the draw one is strict because it keeps one refresh of headroom inside it.

## What invalidates a run

A run is invalid, and is repeated, when resolution, refresh rate or scaling differs from the reference;
when the machine runs on battery or another application is in the foreground; when the tablet, stylus or
capture setup differs from the recorded conditions; when the scenario is not the one above or the pen
paused inside a stroke; when fewer than 30 strokes were counted or a contact or ink frame is ambiguous;
when the capture is below 240 fps or its exposure or focus changed.

A run that misses a budget is valid and is reported. Only an uncountable run is invalid.

## Results

No real run exists yet: F1.2 films the first one. Each row names its capture file.

| Date | Shell | Machine | Resolution | p50 perceived | p95 perceived | p95 draw | Dropped | Verdict | Capture |
|---|---|---|---|---|---|---|---|---|---|
| - | - | - | - | - | - | - | - | - | - |
