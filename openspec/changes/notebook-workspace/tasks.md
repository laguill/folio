# Tasks

## 1. Notebook
- [x] 1.1 Preserve annotated and legacy pages. Verify: `cargo nextest run --workspace`.
- [x] 1.2 Implement navigation, note controls, shape selection and resume. Verify: `pnpm test`, `pnpm test:e2e` and `pnpm build`.
- [x] 1.3 Check formatting and lint. Verify: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `pnpm lint`.
- [ ] 1.4 Verify on Windows and Linux with a tablet. Run `pnpm dev` and check zoom, erasing and writing feel; follow `docs/perf.md`.
