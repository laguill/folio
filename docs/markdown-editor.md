# Markdown editor

Open the page menu and choose **Markdown editor**. Start a new Markdown
note or open a UTF-8 `.md` or `.qmd` file up to 1 MiB. The notebook stays
mounted behind the dialog. Its shortcuts are suspended while editing.

- **Source** edits the text directly, including headings, links and cells.
  New line breaks follow the first line ending in the file, or LF in a new note.
- **Visual** offers a field for each supported plain paragraph. Other blocks
  appear as inert text. Keep edits to one plain line per field. To add markup,
  return to Source first. If a change cannot be mapped, the field keeps the
  draft for correction. See [the parser limits](roadmap.md).
- **Save a copy** (`Ctrl+S`) asks for a new filename on desktop. Keep the
  original extension. Existing destinations are refused even if the system
  dialog offers to replace them. The web preview requests a download and
  keeps the draft marked as unsaved because it cannot confirm completion.
- **Close** or `Escape` returns to the notebook. Confirm before discarding
  changes. Closing the desktop window while editing first closes the editor.

The draft lives in memory until export. External changes are not tracked.
The editor does not run code, render HTML or load embedded resources.
MDX remains outside this file contract: embedding a React component in the
interface does not require storing JSX or executing imports from a note.
