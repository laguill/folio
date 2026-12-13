# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. `folio-pen` crate

- [x] 1.1 Add `crates/folio-pen` to the workspace, with `evdev` under
  `cfg(target_os = "linux")` only, and `serde` for the event payload.
  - Verify: `cargo tree -p folio-pen --target x86_64-unknown-linux-gnu | grep -q 'evdev v0.13'`
- [x] 1.2 Detect the pen by vendor `0x28bd`, product `0x0935`, a name containing `Pen`, and the three
  supported axes; read pressure and tilt ranges from `absinfo`.
  - Verify: `grep -q 'contains("Pen")' crates/folio-pen/src/device.rs && grep -q 'get_absinfo' crates/folio-pen/src/device.rs && grep -q 'VENDOR' crates/folio-pen/src/device.rs`
- [x] 1.3 Decode raw `EV_ABS` events into one normalized `PenSample` per `SYN_REPORT`: pressure in
  `[0, 1]`, tilt in `[-1, 1]`, kernel timestamp in microseconds, no non-finite value on a degenerate
  range.
  - Verify: `cargo nextest run -p folio-pen decoder`
- [x] 1.4 Run one named thread that updates shared `PenState`, calls the sink, logs a missing or
  unreadable device once, and retries every two seconds.
  - Verify: `cargo check -p folio-pen --all-targets && grep -q 'PermissionDenied' crates/folio-pen/src/device.rs`

## 2. Delivery to the canvas

- [x] 2.1 Start the reader in the Tauri shell on Linux and emit `pen-sample` with the sample payload.
  - Verify: `grep -q 'folio_pen::start' apps/desktop/src-tauri/src/main.rs && grep -q '"pen-sample"' apps/desktop/src-tauri/src/main.rs`
- [x] 2.2 Listen to `pen-sample` in `paper.ts`, keep the last sample, use it for pen pressure and tilt
  only when received less than 50 ms ago, and keep the pointer fallback otherwise.
  - Verify: `grep -q 'PEN_FRESH_MS = 50' apps/desktop/src/paper.ts && grep -q 'onPenSample' apps/desktop/src/paper.ts && pnpm test`
- [x] 2.3 Keep the rendered width formula untouched: no tilt rendering in this change.
  - Verify: `grep -A2 'private width' apps/desktop/src/paper.ts | grep -q '1 + 3'`
- [x] 2.4 Keep the frontend silent outside Tauri: no event API, no throw, no listener leak on
  `destroy`.
  - Verify: `grep -q 'tauri?.event?.listen' apps/desktop/src/folio.ts && pnpm build`

## 3. Packaging and documentation

- [x] 3.1 Add `packaging/udev/60-folio-pen.rules` matching input `event*`, vendor, product and name,
  with `TAG+="uaccess"`.
  - Verify: `grep -q 'TAG+="uaccess"' packaging/udev/60-folio-pen.rules && grep -q 'idVendor}=="28bd"' packaging/udev/60-folio-pen.rules && grep -q 'ATTRS{name}=="\*Pen\*"' packaging/udev/60-folio-pen.rules`
- [x] 3.2 Document rule installation, `evtest` verification, and the absent or unreadable device
  behaviour.
  - Verify: `grep -q 'udevadm control --reload-rules' docs/pen-input.md && grep -q 'evtest' docs/pen-input.md && grep -q '50 ms' docs/pen-input.md`

## 4. Gates

- [x] 4.1 Rust format, lints and workspace tests.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo nextest run --workspace`
- [x] 4.2 Frontend lint, tests and bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 4.3 Licences and sources, including `evdev` and its transitive crates.
  - Verify: `cargo deny check`
- [ ] 4.4 Desktop crate resolves and lints (needs GTK/WebKitGTK; covered by the CI desktop job when
  the container lacks them).
  - Verify: `cargo clippy --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings`
