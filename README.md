# Folio

Handwriting notebook for Linux and Windows, local-first, with OCR into plain Markdown.

Status: the v1 loop is implemented. One page, stylus ink with pressure and tilt, saved as a plain
versioned JSON file and reopened identical. OCR, multiple pages and sync arrive through later OpenSpec
changes.

## Stack

- Rust workspace for the UI-agnostic document core.
- Vite + React + TypeScript for the frontend.
- OpenSpec for change-driven specs.
- Biome, Vitest, Playwright, rustfmt, clippy, nextest, cargo-deny in CI.

The desktop shell is Tauri 2, with WebKitGTK on Linux and WebView2 on Windows; the two latency budgets
and the reopening condition are in `docs/adr/0003-latency-budgets.md` and
`docs/adr/0002-shell-tauri.md`. See `docs/adr/0001-stack.md` for the stack, `docs/perf.md` for the
latency protocol and `docs/format.md` for the page file.

## Commands

```bash
pnpm install
pnpm dev                                                     # frontend
cargo run --manifest-path apps/desktop/src-tauri/Cargo.toml  # desktop app, with pnpm dev running
pnpm test                                                    # Vitest
pnpm lint                                                    # Biome
cargo test                                                   # Rust core
cargo nextest run                                            # if installed
cargo clippy --workspace --all-targets -- -D warnings
cargo deny check
```

## Workflow

Every non-trivial change starts as an OpenSpec change:

```text
/openspec-propose <what you want>
/openspec-apply-change
/openspec-archive-change
```

Read `docs/constitution.md` before changing architecture. Read `docs/factory.md` for the free
issue-to-PR loop, `docs/agent-hosting.md` for the agent hosts, `docs/build-in-public.md` for the
publishing cadence, and `docs/brand.md` for the Folio palette. Read `AGENTS.md` if you are an agent.
