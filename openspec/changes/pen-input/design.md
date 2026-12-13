# Design

## Context

The Tauri shell runs on WebKitGTK, which reports `pointerType: "pen"` and a usable position but a
constant `pressure`. The kernel already has the truth: the XP-Pen Deco LW exposes absolute pressure
and tilt through evdev. The owner wants the most faithful stroke, and the page model already stores
pressure in `[0, 1]` and tilt in degrees; only the values are wrong.

## Goals / Non-Goals

**Goals:** real pressure and tilt on Linux, delivered with low overhead, with the pointer path still
working when evdev is unavailable. The core stays portable and the page format does not move.

**Non-Goals:** drawing tilt-dependent outlines, reading position from evdev, changing the Windows
path (WebView2 delivers pressure there), packaging the udev rule as a deb/rpm.

## Decisions

### `folio-pen` is a separate crate

The crate depends on `evdev` only under `cfg(target_os = "linux")`, and its device module is gated the
same way. `folio-core` imports nothing from it, so a Windows build of the workspace still compiles.
The crate is a workspace member so the existing `nextest`, `clippy` and `cargo-deny` gates cover it.

Alternative rejected: a module inside `folio-core`. It would put a Linux-only dependency in the
portable crate and break the constitution's portability rule.

### `evdev` instead of hand-decoded `input_event`

`evdev` 0.13 (Apache-2.0 OR MIT) performs the `EVIOCG*` ioctls, exposes `absinfo` and returns typed
events. Hand-rolling the ioctl numbers and the 24-byte `input_event` layout is where a silent
endianness or padding bug hides; the crate is small and its licence is already allowed by
`deny.toml`. The decoder itself stays ours and pure: it takes `(kind, code, value, time_us)` tuples,
so tests need no file descriptor and no hardware.

### Raw decoding and scaling are pure and tested

`Decoder::apply` only reacts to `EV_ABS` pressure and tilt, and emits a `PenSample` on `SYN_REPORT`.
Ranges come from `absinfo`: pressure uses `(value - min) / (max - min)` clamped to `[0, 1]`; tilt uses
`value / max(|min|, |max|)` clamped to `[-1, 1]`, so the neutral position is zero whatever the
asymmetry. A degenerate range (min == max) yields `0.5` pressure and `0.0` tilt rather than a NaN.

### Detection by identity, not by event number

The reader scans `/dev/input/event*`, opens each node and keeps the one whose `InputId` matches vendor
`28bd`, product `0935`, whose name contains `Pen`, and which supports the three axes. Event numbers
change across boots and connections, so a hard-coded `event17` is not an option.

### Shared state plus a sink

`start(sink)` spawns one named thread. For every completed sample it updates `PenState` (an
`Arc<Mutex<Option<PenSample>>>` readable from anywhere) and calls `sink` on the same thread. The
Tauri shell uses the sink to emit; the state is there for a future non-Tauri consumer and for tests.
A failed open is logged once, then retried every two seconds; a device that disappears is reopened the
same way.

### Freshness is measured at receipt

The sample carries the kernel timestamp in microseconds since the epoch, but the frontend measures
freshness with `performance.now()` at handler entry. Both clocks are monotonic enough for a 50 ms
window, and receipt time is what matters for the canvas. The point's `time_us` keeps coming from the
`PointerEvent`, so saved pages stay on one clock. Pen tilt is normalized, so `paper.ts` multiplies it
by 90 to keep the existing degrees convention of `Point::tilt_x`; rendering tilt is a later change.

### Fallback is the current code path

If no sample arrived in the last 50 ms, `paper.ts` uses `event.pressure` and `event.tiltX/tiltY`
exactly as before. The missing-device message is printed once by the reader; the frontend never
throws when the event API is absent (web build, tests).

## Risks / Trade-offs

- **Permission denied is silent by design.** Without the udev rule the app keeps the old behaviour;
  `docs/pen-input.md` tells the owner how to check with `evtest`. The reader distinguishes
  "permission denied" from "not found" in its one log line.
- **A 50 ms window can reuse a sample across a few pointer moves.** That is the requested contract;
  matching kernel timestamps to pointer events would need a shared clock and is a later change.
- **Tilt normalization assumes the device range is the physical range.** It only affects the stored
  degrees, not the width; the rendering change will validate the convention on hardware.

## Migration Plan

Install the udev rule, replug the pen, start the app. Without the rule nothing changes. Rollback is
removing the rule and the crate; no file format changes, so existing pages open as before.
