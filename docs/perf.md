# Latency protocol

How Folio measures pointer-to-paint, and how two runs stay comparable.

Pointer-to-paint means what the user sees: the pointer sample to the pixels displayed on screen. That
perceived latency is the product budget, **p95 at or under 40 ms** at **3840x2160** on the reference
machine. The draw latency, the sample to the frame submitted to the compositor, stays as a diagnostic
and as the **internal budget, p95 strictly under 30 ms**. Dropped frames must stay at or under **1%**
during continuous writing. `docs/adr/0003-latency-budgets.md` records why, and `docs/constitution.md`
makes both budgets mandatory.

This document defines how those numbers are produced. It exists so that the shell choice (ADR 0002)
and every later canvas change can be judged on the same measurement.

## Reference conditions

A run is comparable only when all of these hold.

| Condition | Reference value |
|---|---|
| Machine | Lenovo X1, Intel UHD graphics |
| Display mode | 3840x2160, 60 Hz, 100% scaling (`devicePixelRatio` 1) |
| Power | plugged in, performance profile, no battery saving |
| Load | no other application in the foreground, no build or sync running |
| Shell | Tauri 2 (WebKitGTK on Linux, WebView2 on Windows) |
| Window | maximised, probe page alone, no devtools open |

`devicePixelRatio` other than 1 means the compositor scales the buffer: the recorded ratio is printed,
and the run is not comparable with a 100% run.

## Scenario

The scenario is fixed and deterministic: `diagonal-scribble-4k`.

- 2000 input samples spread over 900 animation frames (about 15 s at 60 Hz).
- A wide diagonal scribble across the whole page, 4 CSS px stroke, one continuous path.
- Generated from seed `20261213` by a linear congruential generator inside the probe, so points are
  identical point for point on every run and every machine.
- Input timestamps are placed inside the frame interval that precedes the frame that draws them,
  which models a pointer that keeps delivering samples between frames.

The probe emits the points itself. It does not read a real digitiser, so device, USB and kernel
latency are outside the measurement. Both shells are measured the same way, so comparisons between
them stay fair.

## Definitions

**Perceived pointer-to-paint** is `draw_us - input_us + one refresh interval` for one sample:

- `input_us` is when the input sample becomes available to the app, in integer microseconds on the
  webview clock.
- `draw_us` is the timestamp of the animation frame whose callback draws that sample. That is the
  moment the frame is submitted to the compositor.
- One refresh interval is `1000 / refresh_hz` milliseconds: 16.667 ms at 60 Hz. It is the shortest
  time in which the compositor can display a submitted frame.

The webview cannot observe presentation directly: WebKitGTK exposes no reliable presentation feedback,
and WebView2 does not expose a per-frame one either. The perceived value is therefore computed, not
recorded, and it is a **floor**: a real run can be slower than the printed number if the compositor
stalls. Two things guard that gap: the dropped-frame percentage, which counts frames that never ran,
and the internal draw budget, which keeps one frame of headroom inside the product budget.

**Draw latency** is `draw_us - input_us`. It is the engineering number: what the app and the webview
spend before the frame leaves the process. It is printed on every run as a diagnostic and it is the
internal budget.

**p50 and p95** are nearest-rank percentiles of the sorted per-sample latencies: rank
`ceil(p/100 * n)`, clamped to `[1, n]`. For 2000 samples, p95 is the 1900th value. No interpolation,
so a number can be recomputed by hand from the trace.

**Dropped frames** are animation frames that never ran, from the probe's counters:
`100 * (expected - painted) / expected`, where `expected` is the number of refresh intervals the run
covered and `painted` is the number of animation frame callbacks that ran.

## Budgets

Both latency budgets and the frame limit are printed on every run and all three are mandatory. A
verdict is a pass only when all of them hold.

| Budget | Statistic | Limit | Fails when |
|---|---|---|---|
| Product, perceived | p95 perceived | `<= 40 ms` | perceived p95 is above 40.00 ms |
| Internal, draw | p95 draw | `< 30 ms` | draw p95 is 30.00 ms or more |
| Frames | dropped | `<= 1 %` | more than 1% of expected frames never ran |

The perceived comparison is inclusive because 40 ms is the calibrated limit beyond which a stroke no
longer follows the tip; the draw comparison is strict because it is the constitution's existing rule
and it must keep one refresh of headroom. The limits are constants in `crates/folio-perf`. The CLI
flags `--max-p95-perceived`, `--max-p95-draw` and `--max-dropped` exist to explore a trace on other
hardware; any result cited for the product must come from the default limits.

## Tools

Two pieces, one trace format, `folio.perf.trace/1`:

- `perf/probe.html` + `perf/probe.js`: the recorder. Runs inside the webview under test, at 4K,
  drives the scenario and emits the trace JSON.
- `crates/folio-perf`: the analyzer. Validates the trace, prints the perceived and draw latencies,
  the dropped-frame percentage, both budgets with their verdict, and the overall verdict. Exit codes:
  `0` pass, `1` usage or I/O, `2` gate failure, `3` unusable or synthetic trace.

## Procedure

1. Set the display to 3840x2160, 60 Hz, 100% scaling, plugged in, nothing else running.
2. Open the probe in the shell under test, full window, and pass the host fields:

   ```text
   perf/probe.html?samples=2000&frames=900&seed=20261213&hz=60&stroke=4
     &os=linux&machine=Lenovo%20X1&cpu=Intel%20UHD&shell=tauri-webkitgtk&version=0.1.0
   ```

3. Let the run finish. The probe prints the trace JSON and copies it from the "Copy trace JSON" button,
   or from `window.__folioPerfJson` in the console.
4. Save it under `perf/results/<date>-<host>-<shell>.json`.
5. Analyse it:

   ```bash
   cargo run -p folio-perf -- analyze perf/results/<file>.json --out perf/results/<file>.report.json
   ```

   The printed block looks like this:

   ```text
   clock    : perceived = draw + one 16.67 ms frame at 60.0 Hz
   perceived: p50 22.10 ms, p95 39.80 ms, max 51.20 ms (budget p95 <= 40.00 ms: pass)
   draw     : p50 5.43 ms, p95 23.13 ms, max 34.53 ms (budget p95 < 30.00 ms: pass)
   dropped  : 0.11 % (899/900 frames painted, budget <= 1.00 %: pass)
   gate     : PASS
   ```

6. Copy the printed block into the results table below and into the change or PR that cites it.

A run is invalid, and must be repeated, when: the resolution or scaling is wrong, fewer than 2000
samples were recorded, the analyzer rejects the trace, the machine was on battery, or another
application was in the foreground. A run that fails a budget is still a valid run: report it.

## Results

Real runs are added here as they are produced. Nothing is recorded yet: the Tauri 2 spike (F1.2 of
`shell-latency-spike`) produces the first row.

| Date | Shell | Machine | Resolution | p50 perceived | p95 perceived | p50 draw | p95 draw | Dropped | Gate | Trace |
|---|---|---|---|---|---|---|---|---|---|---|
| – | – | – | – | – | – | – | – | – | – | – |

## Synthetic traces

`cargo run -p folio-perf -- synth --out /tmp/synthetic.json` writes a trace marked
`host.synthetic: true`, for exercising the analyzer and the CLI. The analyzer prints its statistics but
never a verdict, and exits `3`. Synthetic numbers must never appear in the results table.

## Known limitations

- No presentation feedback in either webview, hence the fixed one-frame offset. The perceived value is
  a floor, not an upper bound; a compositor stall longer than a frame shows up as dropped frames, not
  as a higher percentile.
- The probe's synthetic input excludes digitiser latency; it measures the shell and the paint path.
- A 4K screen at 60 Hz gives about 16.7 ms per frame, so the 40 ms product budget leaves roughly 2.4
  frames and the 30 ms draw budget leaves roughly 1.8 frames. A run close to either limit is not
  comfortable, whatever the verdict says.
- The probe draws with the 2D canvas API. The real ink surface may paint differently; F1.2 uses this
  probe as the shell baseline, and P2 re-measures the real surface with the same protocol.
