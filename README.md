# Velka

Local-first handwriting notebook and knowledge workspace with open Markdown files.

Previously called Folio. Read the [migration guide](docs/velka-migration.md)
before switching installations. The `.folio` page format is unchanged.

Long-term direction: [local Markdown vaults, editable ink and optional Quarto](docs/adr/0006-document-architecture.md).
The [document roadmap](docs/roadmap.md) lists planned capabilities and acceptance tests.

Status: the v1 loop is implemented. One page, stylus ink with pressure and tilt, saved as a plain
versioned JSON file and reopened identical. The desktop app also offers per-stroke colours, optional
freehand shape cleanup, a configurable save folder with a persisted default, an Aceternity-inspired
shell, signed automatic updates through GitHub Releases, and an ephemeral screen annotation overlay
with click-through mode, undo/redo, PNG/JSON export and opt-in persistence. OCR, multiple pages and
sync arrive through later OpenSpec changes.

## Stack

- Rust workspace for the UI-agnostic document core.
- Vite + React + TypeScript for the frontend.
- OpenSpec for change-driven specs.
- Biome, Vitest, Playwright, rustfmt, clippy, nextest, cargo-deny in CI.

The desktop shell is Tauri 2, with WebKitGTK on Linux and WebView2 on Windows; the two latency budgets
and the reopening condition are in `docs/adr/0003-latency-budgets.md` and
`docs/adr/0002-shell-tauri.md`. See `docs/adr/0001-stack.md` for the stack, `docs/perf.md` for the
latency protocol, `docs/format.md` for the page file, `docs/updates.md` for the signed update feed
and release procedure, `docs/i18n.md` for the English/French language selection and persistence, and
`docs/screen-annotation.md` for the screen annotation overlay and its platform limits.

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
issue-to-PR loop, `docs/agent-hosting.md` for the agent hosts, `docs/best-practices.md` for the CI
and agent security rules, `docs/build-in-public.md` for the publishing cadence, and `docs/brand.md`
for the Velka palette. Read `AGENTS.md` if you are an agent.
