# Agent rules

Read `docs/constitution.md` first. It wins over convenience.

## Change flow

- Non-trivial work starts with an OpenSpec change in `openspec/changes/`.
- One change at a time. Do not mix unrelated refactors in a change.
- Each PR starts from `main`, or the stacking is announced in the PR body and merged in order.
- Every task in `tasks.md` must name its verification command.
- Archive a change only after the checks pass.

## Architecture

- `crates/folio-core` is UI-agnostic: no Tauri, no Electron, no React, no filesystem assumptions.
- The canvas owns rendering and input. Keep the live stroke outside React state.
- Files are the source of truth. SQLite is an index and must be rebuildable.
- No Convex, no hosted DB, no auth in v1.
- Do not embed tldraw without a commercial licence decision. Excalidraw is MIT.

## Quality gates

Run before claiming a task done:

```bash
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo nextest run --workspace
pnpm lint
pnpm test
pnpm build
```

## Cross-platform

- Every feature must be checked on Linux and Windows.
- Do not add a Linux-only dependency to the core.
- Keep line endings LF and paths relative in the repo.

## Licences

- New dependency: check the licence before adding it.
- GPL/AGPL code is allowed only if the whole app stays GPL-compatible.
- Record every exception in `docs/adr/`.
