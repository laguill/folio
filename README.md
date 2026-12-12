# Folio

Handwriting notebook for Linux and Windows, local-first, with OCR into plain Markdown.

Status: walking skeleton. The canvas, pressure pipeline and OCR arrive through OpenSpec changes.

## Stack

- Rust workspace for the UI-agnostic document core.
- Vite + React + TypeScript for the frontend.
- OpenSpec for change-driven specs.
- Biome, Vitest, Playwright, rustfmt, clippy, nextest, cargo-deny in CI.

The desktop shell is not frozen yet. A latency spike will choose between Tauri and Electron; see
`docs/adr/0001-stack.md`.

## Commands

```bash
pnpm install
pnpm dev          # frontend
pnpm test         # Vitest
pnpm lint         # Biome
cargo test        # Rust core
cargo nextest run # if installed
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
