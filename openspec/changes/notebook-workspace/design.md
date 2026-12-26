# Design

## Context
Paper renders at device scale. The input handlers currently assume one CSS pixel per page unit. Loading resets gesture history to an empty sheet.

## Goals / Non-Goals
Keep ink imperative, store editable notes with the page and preserve old files. Handwriting and equation OCR need a separate model decision per `ocr-spike`.

## Decisions
Use a scrollable sheet, bounded canvas backing store, inverse pointer mapping and a scaled HTML note layer. Seed history with loaded strokes and account for a new session clock. Use v3 for annotated pages so v2 readers refuse them.

## Risks / Trade-offs
Large zoom can soften ink at the backing store limit. Verify alignment, file round trips and tablet latency before release.
