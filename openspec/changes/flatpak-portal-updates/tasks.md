## 1. Portal
- [x] 1.1 Implement and verify the monitor. Verify: `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` and `cargo clippy --workspace --all-targets -- -D warnings`.
- [x] 1.2 Route Flatpak checks through the portal and update guidance. Verify: `pnpm lint`, `pnpm build`, `pnpm test`, `pnpm test:e2e`.
- [ ] 1.3 Check both platforms. Verify: `gh pr checks`.
