# ADR 0001: stack and boundaries

Status: accepted for the walking skeleton; the shell decision moved to ADR 0002.

## Context

We need handwriting on Linux and Windows with a 4K display, plain-file storage, and OCR into a
Markdown vault. Existing apps either target mobile first (Saber), lack a Windows build (most
Linux-native tools), or lock the note model into a proprietary canvas.

## Decision

- **Core:** Rust crate `folio-core`, UI-agnostic. Owns points, strokes, bounds, document format,
  exports, hit-testing and later the OCR/sync traits.
- **Frontend:** Vite + React + TypeScript. The canvas is imperative; React owns chrome and panels,
  not the live stroke.
- **Canvas:** custom ink surface. Excalidraw is the reference for diagram blocks, not the primary
  surface. tldraw is excluded until a commercial licence is bought.
- **Shell:** Tauri 2. This decision moved to ADR 0002: accepted, with the WebKitGTK 4K risk and a
  reopening condition on the F1.2 latency spike. Tauri on Linux uses WebKitGTK, which stays the main
  performance risk for a 4K canvas.
- **Storage:** plain files plus a rebuildable SQLite/FTS5 index. No Convex, no hosted database.
- **Auth:** none in v1. A single-user desktop app relies on the OS session. Auth arrives only with
  a sync service.
- **Specs:** OpenSpec, change by change.

## Consequences

- The shell can change without rewriting the core.
- The canvas must prove its latency before the team invests in UI.
- No proprietary canvas licence cost at the start.
- Sync and auth remain future changes, not assumptions in the core.
