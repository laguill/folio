## Context
The shell saves one page per folder and the canvas owns live strokes.
## Goals / Non-Goals
Keep the page codec, preserve the original document and avoid a database. No cloud synchronization.
## Decisions
Store notebook titles and order in a local versioned manifest. Use stable page IDs independent of user titles. Keep the existing working-folder document accessible. Save edits before switching, stop on failure. Reuse Paper and the tablet event pipeline.
## Risks / Trade-offs
Unreadable data must block writes. Switching resets undo history. Hardware and cross-platform checks remain necessary.
