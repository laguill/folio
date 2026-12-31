## ADDED Requirements

### Requirement: Present Velka consistently
User-facing app strings, installation metadata and linked documentation SHALL
use Velka and the `laguill/velka` repository while preserving data formats.

#### Scenario: Open the app
- **WHEN** a user opens the app or update interface
- **THEN** Velka branding appears and existing local page files remain readable

#### Scenario: Follow an old repository link
- **WHEN** a user opens the former GitHub URL
- **THEN** GitHub redirects to the renamed repository

### Requirement: State the installation boundary
The new Flatpak ID SHALL coexist with the old package and migration docs SHALL
avoid promising automatic data migration.

#### Scenario: Verify Flatpak launch
- **WHEN** the new package starts
- **THEN** it detects its own Flatpak ID and launches the rebranded executable
