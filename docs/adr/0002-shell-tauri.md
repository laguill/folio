# ADR 0002: Tauri 2 as the desktop shell

Status: accepted. Supersedes the "Shell" decision in ADR 0001.

## Context

ADR 0001 deferred the shell to a latency spike, with Tauri 2 and Electron as candidates. The owner has
since decided the shell is Tauri 2, on structural grounds rather than on a benchmark:

- The core is Rust (`folio-core`); Tauri 2 runs it in-process, Electron would need a sidecar or FFI.
- Tauri 2 ships AppImage/deb and msi from one codebase, which matches the P6 packaging target.
- The webview is the system one: WebKitGTK on Linux, WebView2 on Windows. That keeps the installed
  size and the licence surface (MIT/Apache-2.0) small, with no bundled browser runtime.

The remaining question is not which shell, but whether Tauri 2 can hold the canvas latency gate. At the
time of this ADR the constitution stated pointer-to-paint p95 under 30 ms at 3840x2160 with at most 1%
dropped frames; ADR 0003 split that into a perceived product budget of 40 ms and an internal draw
budget of 30 ms. WebKitGTK is the risk: it composites in a separate process, has a history of slow 4K
software paths, and its paint timing is not observable from JavaScript.

## Decision

Use **Tauri 2** as the Folio desktop shell.

- `folio-core` stays UI-agnostic; Tauri lives in the app crate only.
- The canvas is a custom imperative surface; React owns chrome and panels.
- The latency gate is measured with the filmed protocol in `docs/perf.md`, through Tauri 2 on the
  reference X1 at 3840x2160 with the XP-Pen, and the numbers are recorded in its results table.
- Electron is not evaluated as an alternative. The spike measures Tauri against the gate, not against
  another shell.

## Consequences

- One Rust toolchain, one codebase, two installers, no Node runtime shipped.
- Linux canvas performance now depends on the system WebKitGTK version. Users on older distributions
  may see worse numbers than the reference machine.
- WebView2 on Windows is evergreen and updates with the OS; WebKitGTK varies by distribution, so
  Linux measurements must record the WebKitGTK version.
- Deployment must state the minimum WebKitGTK version once the spike shows which one holds the gate.

## Risk: WebKitGTK on a 4K canvas

The risk is real and recorded in the roadmap: if WebKitGTK cannot submit a 4K ink frame in time, the
product promise fails regardless of the rest of the stack. Mitigations, in order:

1. **Measure before building.** F1.2 runs the protocol on the reference machine before any canvas
   work starts (P2).
2. **Reduce painted area.** Dirty-rectangle invalidation and a viewport smaller than the full page
   buffer, if the first numbers are close to the gate.
3. **Compositor hints.** Disable unnecessary transparency and shadows, and keep the ink layer on its
   own surface.
4. **Fallback shell.** If the gate is missed and the mitigations do not close the gap, the decision is
   reopened (below). Electron with a software-friendly canvas, or a WebView2-only Windows client plus
   a native GTK surface on Linux, are the candidates; the Rust core and the protocol survive
   either way.

## Reopening condition

This decision is **reopened** if the F1.2 spike misses either latency budget of ADR 0003: perceived
pointer-to-paint p95 above 40 ms, draw p95 of 30 ms or more, or more than 1% dropped frames, at
3840x2160 on the reference X1, measured with `docs/perf.md` and recorded in its results table.

Reopening means: keep the core, run the same protocol on the alternative host, and record the outcome
in a new ADR. It does not mean tuning the gate, changing the scenario, or reporting a simulated or
non-reference machine number as a result.

The decision is also reopened if a later change makes the canvas slower and the re-measurement misses
the gate, per the constitution's rule that a performance regression blocks the change.
