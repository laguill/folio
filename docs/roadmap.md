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
