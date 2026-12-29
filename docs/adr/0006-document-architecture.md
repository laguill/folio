# ADR 0006: Local Markdown notes with editable ink and optional Quarto

Accepted 2026-12-29 as product direction. See the [roadmap](../roadmap.md)
for delivery gates. This decision leaves the [page codec](../format.md) intact.

## Context

A writer may sketch a circuit, refine its explanation in Obsidian, ask an
agent to find related notes and publish the experiment with Quarto. Each tool
needs to recognize the files it owns. A saved editor tree would require an
export before another tool could edit the prose. An HTML page would also need
extra conventions to recover pen samples and executable cells.

## Decision

| File | Authority and recovery |
| --- | --- |
| `.md` | Ordinary notes. CommonMark with GFM, YAML front matter and Obsidian extensions including wikilinks and embeds. Human OCR corrections belong here. |
| `.qmd` | Quarto source, including cell options, citations and cross-references. Preserve this dialect through edits. |
| `.folio` | Editable ink and free-form geometry. Keep pressure, tilt and object identity in the versioned source. |
| `.svg` | Portable preview for a Folio drawing. Regenerate only previews known to belong to Folio. Treat other SVGs as user assets. |
| HTML | Publication output or isolated interactive content embedded in a note. |

Open existing vaults in place. No mandatory import, account, folder layout or
conversion to a notebook. Keep the notebook's page ordering independent of the
vault's file tree. Indexes for search, backlinks and graph views are disposable.
CLI and MCP clients follow the same file and conflict rules as the desktop.

### Example: an editable sketch

```text
Lab/
  Bridge.md
  Bridge.assets/
    circuit.folio
    circuit.svg
```

`Bridge.md` contains `![Bridge circuit](Bridge.assets/circuit.svg)`. Any
Markdown reader with SVG support can display it. Folio can offer pen editing
when the source association is verified. A missing source leaves a viewable
image. A missing preview leaves recoverable ink. A shared basename alone
never authorizes overwriting a file. The association and rename protocol
must be specified before enabling writes.

### Editing and trust

Keep the original source alongside the visual representation in memory.
Apply edits to known source ranges. Preserve unknown blocks verbatim and
offer source editing if a safe range cannot be determined. On a concurrent
disk change, retain the draft and require conflict resolution before replacing
the file. Re-running OCR offers a suggestion and preserves reviewed text.

Opening, indexing, switching modes and saving must never execute cells, run
project hooks or activate embedded scripts. Require an explicit action and
project trust for execution, including Quarto rendering. Isolate interactive
HTML from filesystem access, shell commands and the Tauri bridge. Missing
publishing tools must leave the source readable and editable.

## Consequences

Backups must include the sketch sources and linked resources. A preview
can lag after an interrupted write; surface that state and retry from ink.
Keep parsing, indexing and publication off the live pen path.

Use [OpenKnowledge](https://github.com/inkeep/openknowledge) as a reference
for visual and source editing, Rnote for ink, OneNote for free placement and
[Quarto](https://quarto.org/docs/) for publication. Test Tiptap, CodeMirror
and unified/remark against the preservation gate before adopting libraries.
MDX remains optional and deferred. This decision imports no third-party code.
