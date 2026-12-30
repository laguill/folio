# Document roadmap

[ADR 0006](adr/0006-document-architecture.md) sets the direction. Each stage
below needs its own scoped change and Linux and Windows verification. The
[writing budget](adr/0004-app-side-latency-gate.md) applies throughout.

## 1. Prove source preservation

Before selecting the editor stack, run the following experiment on disposable
copies of `Bridge.md` and `Bridge.qmd`. Use this body for both, preserving
the final newline. Include a CRLF variant.

````markdown
---
title: "Bridge" # keep this comment
tags: [lab, test]
---

See [[Circuits|the circuit]] and ![[sketch.svg]].

Change this sentence.

::: {.unknown-block}
Keep **this** intact.
:::

```{python}
#| label: bridge
raise RuntimeError("unexpected execution")
```
````

1. Open in source mode, switch to visual mode and back, save and reopen.
   Compare bytes against the original. Expect zero differences.
2. Replace `Change` with `Edit` visually. Compare against a copy with only
   that substitution. Verify that no interpreter or renderer was launched.
3. Edit the file externally while a draft is open. Verify both versions survive
   the attempted save. Require an explicit resolution.
4. If the editor cannot isolate the change, offer source editing and keep
   the original untouched. Record this as a failed visual editing gate.

### First experiment: a known source range

On 2026-12-30 the [isolated browser test](../e2e/preservation/source.spec.ts)
passed all four combinations on Linux with Chromium. A plain editable paragraph
and a splice into the original bytes preserved the fixture, including CRLF.
Both the local draft and an external edit completed before save survived.
No browser requests occurred. Linux `strace -f -e trace=execve` showed no
Python, Jupyter, Pandoc or Quarto process during the run.

Run `pnpm exec playwright install chromium --only-shell` once, then
`pnpm exec playwright test -c playwright.preservation.config.ts`. Desktop CI
uses the preinstalled Chrome browser on Linux and Windows.

The first experiment supplied the selected text and displayed only that
paragraph visually. Its source view was read-only.

### Second experiment: automatic paragraph discovery

The [parser](../apps/desktop/src/markdown-blocks.ts) uses markdown-it block
line numbers and original UTF-8 byte offsets. The browser test displays all
eligible paragraphs and keeps the remaining content visible as literal text.
It edits repeated Unicode prose by position, preserves an identical line in
a Quarto cell and remaps subsequent edits after a paragraph changes length.

Only single-line, top-level plain paragraphs with a limited punctuation set
are editable. Leading YAML, fenced code, lists, formatted text and wikilinks
stay read-only. Additional guards cover fenced divs, `%%` comments and `$$`
math. A raw HTML container such as `<div>` can outlive the Markdown block
that introduces it. The entire document stays in source mode in that case.
These guards cover the fixtures and do not implement every combination
of Obsidian and Pandoc syntax. The [Markdown editor](markdown-editor.md)
works on a detached file. Vault navigation remains a separate stage.
Before enabling writes, protect against a competing write between comparison
and replacement and validate more dialect combinations on disposable files.

## 2. Open a vault in place

Start with read-only navigation and search. Enable edits after stage 1.
Resolve aliases, links and backlinks; use them for graph navigation. Delete
and rebuild the test index and compare results. Opening the fixture vault
must leave every source file and its location intact.

## 3. Connect ink and text

Define how a note links an editable drawing to its SVG preview, including moves
and interrupted saves. Test editing a drawing, reopening the note in another
reader and recovering from a missing preview. Repeat OCR after correcting a
sentence and verify the correction survives. Check pen latency during indexing.

## 4. Share access with agents

Expose search and guarded edits through CLI and MCP. Repeat the external edit
test with an agent. Verify a stale edit cannot overwrite a user's changes or
trigger code execution.

## 5. Publish on demand

Add isolated HTML previews and optional Quarto rendering. Verify a machine
without Quarto can still edit the source. In a trusted fixture project,
explicitly render a report with citations, a figure and a computation. Check
that opening an untrusted copy starts no hooks or kernels and that an HTML
preview cannot invoke the desktop bridge.
