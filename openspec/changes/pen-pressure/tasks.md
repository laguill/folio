# Tasks

Run commands from the repository root unless noted.

- [x] 1.1 Accept the Bluetooth uhid reference pen and test USB, Bluetooth and rejection cases.
  - Verify: `cargo test -p folio-pen`
- [x] 1.2 Add `apps/desktop/src/pressure.ts` with profiles, curves and mapping tests.
  - Verify: `pnpm --filter @folio/desktop exec vitest run src/pressure.test.ts`
- [x] 1.3 Map pen samples in `Paper` and add the persisted toolbar selectors with en/fr strings.
  - Verify: `pnpm lint && pnpm test && pnpm build`
- [x] 1.4 Document Bluetooth discovery and pressure response in `docs/pen-input.md` and validate the change.
  - Verify: `grep -q 'Bluetooth' docs/pen-input.md && openspec validate pen-pressure --strict`
- [x] 1.5 Run the repository gates.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo nextest run --workspace --profile ci`
