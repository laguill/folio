# Folio

Handwriting notebook for Linux and Windows, local-first, with OCR into plain Markdown.

Status: walking skeleton. The canvas, pressure pipeline and OCR arrive through OpenSpec changes.

## Stack

- Rust workspace for the UI-agnostic document core.
- Vite + React + TypeScript for the frontend.
- OpenSpec for change-driven specs.
- Biome, Vitest, Playwright, rustfmt, clippy, nextest, cargo-deny in CI.

The desktop shell is Tauri 2, with WebKitGTK on Linux and WebView2 on Windows; the two latency budgets
and the reopening condition are in `docs/adr/0003-latency-budgets.md` and
`docs/adr/0002-shell-tauri.md`. See `docs/adr/0001-stack.md` for the stack.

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

# latency: analyse a trace recorded by perf/probe.html (see docs/perf.md)
# prints perceived p95 (<= 40 ms) and draw p95 (< 30 ms); both are mandatory
cargo run -p folio-perf -- analyze perf/results/<trace>.json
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
