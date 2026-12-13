# Latency protocol

Two things are measured, and they are not the same number.

**Writing feel is the product gate.** The owner draws on the reference machine and gives a verdict: the
stroke follows the tip, or it does not. There is no camera on the reference setup, so the felt verdict
replaces the filmed protocol; ADR 0004 records that change and what it costs.

**App-side latency is the engineering gate.** From the `PointerEvent.timeStamp` of a sample to the
animation frame that presents the ink it produced, **p95 at or under 30 ms** at 3840x2160 on the reference
machine. A regression blocks the change. It is measured on every watched stroke and printed by the watch
mode.

App-side latency excludes the input ingress before the event timestamp (USB or Bluetooth, kernel,
libinput), the compositor's delay, and the panel response. It is optimistic against the 40 ms promise and
must never be quoted as perceived latency; it is comparable across runs, which is what a regression gate
needs.

The 40 ms perceived pointer-to-paint promise from `docs/prd.md` stands. It is unmeasured, and no run
claims it as verified. Dropped frames are unmeasured too.

## Reference conditions

| Condition | Reference value |
|---|---|
| Machine | Lenovo X1, Intel UHD graphics |
| Display | 3840x2160, 60 Hz, 100% scaling |
| Power and load | plugged in, performance profile, nothing else in the foreground |
| Shell | Tauri 2 (WebKitGTK, WebView2), maximised, one blank page, no devtools |
| Tablet | XP-Pen Deco LW, wired for the felt verdict, since Bluetooth adds its own delay |
| Mode | `FOLIO_WATCH=1`, so the per-stroke percentiles are printed |

## Scenario

- One blank page, pen tool, 100% zoom.
- Draw a wide diagonal scribble across the page, top-left to bottom-right, then lift the pen.
- Repeat five times at a natural writing speed, without pausing inside a stroke.

## Measurement

1. Start the app with `FOLIO_WATCH=1` under the reference conditions.
2. Draw the scenario and read the `latency` field of each `folio-watch stroke` line.
3. Take the highest p95 of the five strokes as the run value, and keep the lines so the run is checkable.
4. Record with each run: OS build, WebKitGTK or WebView2 version, GPU driver, and whether the tablet is
   wired or on Bluetooth.

## Recorded runs

App-side latency, reference machine, one run per row.

| Date | Shell | Tablet link | Strokes | p50 | p95 | max | Verdict |
|---|---|---|---|---|---|---|---|
| 2026-12-13 | Tauri 2, WebKitGTK | Bluetooth | 8 | 10 to 13 ms | 19 to 27 ms | 31 ms | follows |

## The filmed protocol, kept for later

The honest measurement of perceived latency films the screen and the stylus at 240 fps in one frame, marks
the contact frame and the first ink frame for each stroke, and divides the frame count by the capture rate.
It needs a camera the reference setup does not have. The method and its validity rules are unchanged from
ADR 0003; they return when a camera exists, and a row measured that way says so in the table.

## What invalidates a run

A run is invalid, and is repeated, when resolution, refresh rate or scaling differs from the reference;
when the machine runs on battery or another application is in the foreground; when the tablet or stylus
differs from the recorded conditions; when the scenario is not the one above or the pen paused inside a
stroke; or when fewer than five strokes were recorded.

A run that misses the gate is valid and is reported. Only an uncountable run is invalid, and a number
nobody produced is never a result.
