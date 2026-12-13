# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Samples carry positions

- [x] 1.1 Decode `ABS_X` and `ABS_Y` into `PenSample { x, y }`, and emit a sample for a
  position-only report so movement reaches the frontend.
  - Verify: `cargo nextest run -p folio-pen decoder_keeps_raw_positions`
- [x] 1.2 Add the two fields to the frontend `PenSample` type.
  - Verify: `grep -q 'Raw tablet X' apps/desktop/src/folio.ts && pnpm build`

## 2. Densified geometry

- [x] 2.1 Buffer evdev samples during a stroke and place them between two pointer events with the
  affine mapping recovered from the interval, clamped to it.
  - Verify: `pnpm test -- resample`
- [x] 2.2 Use a fresh evdev sample whatever the pointer type, and drop the `pointerType === "pen"`
  gate that discarded the reference stylus.
  - Verify: `! grep -q 'pointerType === "pen" ? fresh' apps/desktop/src/paper.ts`
- [x] 2.3 Keep timestamps non-decreasing across the page after densification.
  - Verify: `pnpm test && cargo nextest run -p folio-core decreasing_timestamps`

## 3. Reproducible device access

- [x] 3.1 Ship the rule as `99-folio-pen.rules`, matching `ID_INPUT_TABLET` and the device name, with
  `OWNER` and `MODE="0600"` instead of `uaccess`.
  - Verify: `grep -q 'OWNER=' packaging/udev/99-folio-pen.rules && ! grep -q 'uaccess' packaging/udev/99-folio-pen.rules`
- [x] 3.2 Install it with `sudo packaging/udev/install.sh`, which substitutes the invoking account.
  - Verify: `sh -n packaging/udev/install.sh`
- [x] 3.3 Document both failure modes: no `idVendor` on a Bluetooth `uhid` tablet, and no `uaccess`
  for input devices.
  - Verify: `grep -q 'uhid' docs/pen-input.md && grep -q 'never to' docs/pen-input.md`

## 4. Proving the gain

- [x] 4.1 Print the median cadence per stroke in `folio-cli inspect`, computed in the core.
  - Verify: `cargo nextest run -p folio-core median && cargo run -q -p folio-cli -- synth --out /tmp/f.folio && cargo run -q -p folio-cli -- inspect /tmp/f.folio | grep median`

## 5. Gates

- [x] 5.1 Rust format, lints and workspace tests.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo nextest run --workspace`
- [x] 5.2 Frontend lint, tests and bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 5.3 Licences and sources.
  - Verify: `cargo deny check`
- [x] 5.4 Desktop crate resolves and lints; needs GTK, covered by the CI desktop job.
  - Verify: `cargo clippy --locked --manifest-path apps/desktop/src-tauri/Cargo.toml --all-targets -- -D warnings`
