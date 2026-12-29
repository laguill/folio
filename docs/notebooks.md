# Notebook storage (0.6)

Each working folder is one library. Back up the entire folder together:

- `page.folio` is the original page. Opening a library does not migrate it.
- `folio-notebooks.json` (version 1) records ordered books and pages, display titles,
  the last active page ID, and optional paper style and zoom per page.
- `folio-pages/<id>/page.folio` holds each additional page, using the existing page codec.
  IDs are 32 lowercase hex digits. The reserved ID `root` refers to the original page.
  Renaming a title never moves a file.

The desktop shell periodically saves edits and flushes before changing pages.
Closing the main window requests a final save if dirty. A failed save stops
the close or page turn; check the status and retry after resolving the error.
Use one writer at a time. If the manifest changes externally, reopen the library.
Writes use unique temporary files in the destination directory and replace the target after syncing.
The web preview keeps pages in memory only. Switching pages clears undo history.

Open the top-left sidebar to search titles, add pages and rename entries. Use
Page Up and Page Down to turn pages, or assign those actions in Tablet and stylus.
