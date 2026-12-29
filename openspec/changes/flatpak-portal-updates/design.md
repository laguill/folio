## Context
Flatpak owns the application deployment and verifies its repository.
## Decisions
Use GIO on the GTK main context to keep one UpdateMonitor alive. Compare running, local and remote commits. Request Update only on a new deployment or an explicit check. Leave the current process intact until normal exit. Never run shell commands.
## Risks
The portal may ask for permission or refuse updates that expand permissions. Offer the desktop software manager as fallback. The portal controls polling while Folio runs.
