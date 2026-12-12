# Latency protocol

How Folio measures pointer-to-paint, and how two runs stay comparable.

The gate comes from `docs/constitution.md`: p95 under **30 ms** at **3840x2160** on the reference
machine, with **at most 1% dropped frames** during continuous writing. This document defines how
those three numbers are produced. It exists so that the shell choice (ADR 0002) and every later canvas
change can be judged on the same measurement.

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

**Pointer-to-paint** is `draw_us - input_us` for one sample:

- `input_us` is when the input sample becomes available to the app, in integer microseconds on the
  webview clock.
- `draw_us` is the timestamp of the animation frame whose callback draws that sample. That is the
  moment the frame is submitted to the compositor.

**Presentation** adds one refresh interval to every sample (16.667 ms at 60 Hz). The analyzer prints
it for information; the gate uses the draw value by default, because WebKitGTK exposes no reliable
presentation feedback and because a full extra frame at 60 Hz would make a 30 ms gate unreachable
even for a perfect app. `--present` gates the presented value for anyone who wants the stricter
reading.

**p50 and p95** are nearest-rank percentiles of the sorted per-sample latencies: rank
`ceil(p/100 * n)`, clamped to `[1, n]`. For 2000 samples, p95 is the 1900th value. No interpolation,
so a number can be recomputed by hand from the trace.

**Dropped frames** are animation frames that never ran, from the probe's counters:
`100 * (expected - painted) / expected`, where `expected` is the number of refresh intervals the run
covered and `painted` is the number of animation frame callbacks that ran.

## Tools

Two pieces, one trace format, `folio.perf.trace/1`:

- `perf/probe.html` + `perf/probe.js`: the recorder. Runs inside the webview under test, at 4K,
  drives the scenario and emits the trace JSON.
- `crates/folio-perf`: the analyzer. Validates the trace, prints p50, p95, dropped frames and the
  verdict. Exit codes: `0` pass, `1` usage or I/O, `2` gate failure, `3` unusable or synthetic trace.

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

6. Copy the printed block into the results table below and into the change or PR that cites it.

A run is invalid, and must be repeated, when: the resolution or scaling is wrong, fewer than 2000
samples were recorded, the analyzer rejects the trace, the machine was on battery, or another
application was in the foreground. A run that fails the gate is still a valid run: report it.

## Results

Real runs are added here as they are produced. Nothing is recorded yet: the Tauri 2 spike (F1.2 of
`shell-latency-spike`) produces the first row.

| Date | Shell | Machine | Resolution | p50 draw | p95 draw | Dropped | Gate | Trace |
|---|---|---|---|---|---|---|---|---|
| – | – | – | – | – | – | – | – | – |

## Synthetic traces

`cargo run -p folio-perf -- synth --out /tmp/synthetic.json` writes a trace marked
`host.synthetic: true`, for exercising the analyzer and the CLI. The analyzer prints its statistics but
never a verdict, and exits `3`. Synthetic numbers must never appear in the results table.

## Known limitations

- No presentation feedback on WebKitGTK, hence the fixed one-frame offset for the presented value.
- The probe's synthetic input excludes digitiser latency; it measures the shell and the paint path.
- A 4K screen at 60 Hz gives about 16.7 ms per frame, so the draw budget under 30 ms leaves roughly
  one frame of headroom. A run close to 30 ms is not comfortable, whatever the verdict says.
- The probe draws with the 2D canvas API. The real ink surface may paint differently; F1.2 uses this
  probe as the shell baseline, and P2 re-measures the real surface with the same protocol.
