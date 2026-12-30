# Automatic paragraph discovery

## Why

The preservation experiment requires a unique text selection. A repeated sentence
in a notebook or computational example breaks that assumption.

## What Changes

Identify plain top-level paragraphs from Markdown tokens. Bind visual edits to
source byte ranges and show unsupported content as read-only text.

## Capabilities

### New Capabilities

- `markdown-block-detection`: identify and edit plain paragraphs in the experiment.

### Modified Capabilities

None.

## Impact

Desktop parser module and tests, isolated browser experiment and roadmap.
No live vault writes, document execution or canvas changes.
