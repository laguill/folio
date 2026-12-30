## Context

Browser text controls normalize line endings. Whole-document serialization can
also rewrite unknown syntax.

## Goals / Non-Goals

Measure a single plain paragraph edit. Leave general Markdown parsing, editor
selection and concurrent filesystem locking to separate changes.

## Decisions

Keep the original buffer. Map a known source selection to one editable browser
paragraph and splice its text back into the original buffer. Treat all other
blocks as opaque. Compare disk bytes before saving a draft.

## Risks / Trade-offs

The test simulates an external edit completed before save. A read followed by a
write cannot guard against a writer racing between those operations.
