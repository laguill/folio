# Verification

- [x] 1.1 Test editing and source preservation: `pnpm test`
- [ ] 1.2 Verify native export: `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [x] 1.3 Exercise the page menu and export: `pnpm exec playwright test e2e/markdown.spec.ts`
- [x] 1.4 Validate: `openspec validate markdown-editor --strict`, `pnpm lint`, `pnpm build`
