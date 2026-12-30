# Editing a detached copy

## Context

ADR 0006 protects ink latency and unknown syntax. The parser identifies
single-line prose by byte range.

## Goals / Non-Goals

Provide a first editing loop. Leave vault navigation, in-place writes, rich
inline formatting and Quarto execution outside this change.

## Decisions

Load the editor on demand. A modal keeps the notebook mounted. The file input
supplies bytes, never a path for writing. The native save dialog selects a
fresh destination and the browser preview offers a download. Keep unsupported
syntax inert and preserve original newline sequences outside source edits.

## Risks / Trade-offs

Bound imports to 1 MiB while parsing is synchronous. Keep unsaved drafts in
memory and require explicit discard. A process crash can still lose a draft.
