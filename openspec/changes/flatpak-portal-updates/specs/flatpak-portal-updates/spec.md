## Purpose
Install Folio Flatpak updates without requiring users to use a terminal.
## ADDED Requirements
### Requirement: Automatic installation
Folio SHALL use the Flatpak portal for Flatpak installations, preserving the running session.

#### Scenario: An update becomes available
- **WHEN** Flatpak reports a different remote commit
- **THEN** Folio requests installation without the Tauri binary updater

#### Scenario: An update is installed
- **WHEN** Flatpak finishes installation or reports a newer local deployment
- **THEN** Folio indicates the new deployment will run on next launch

#### Scenario: Portal failure
- **WHEN** deployment is refused
- **THEN** Folio offers graphical software manager guidance without interrupting editing
