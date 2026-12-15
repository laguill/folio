# Spec Delta

## Purpose

Defines how an installed Folio build discovers and installs a newer signed release without a manual
download.

## ADDED Requirements

### Requirement: Updates are checked automatically and manually

The app SHALL check for an update once after a production launch and SHALL expose a manual `Updates`
action. A background failure SHALL be silent, and a manual failure SHALL be visible.

#### Scenario: Update available at launch

- **WHEN** the configured update feed contains a newer version
- **THEN** the app shows the version and an install action without interrupting drawing

#### Scenario: No update

- **WHEN** the feed has the same version
- **THEN** the manual action reports that Folio is up to date

#### Scenario: Offline launch

- **WHEN** the automatic check cannot reach the feed
- **THEN** the app keeps working and does not show a blocking error

### Requirement: Installation is signed and user controlled

The app SHALL download and install only an update whose signature verifies against the configured
public key. It SHALL ask before installing and restarting.

#### Scenario: Install an update

- **WHEN** the user selects `Install and restart`
- **THEN** the app shows download progress, installs the verified update and restarts into the new
  version

#### Scenario: Postpone

- **WHEN** the user selects `Later`
- **THEN** the update card closes and the current version keeps running

#### Scenario: Invalid signature

- **WHEN** the downloaded artifact does not match the configured signature
- **THEN** installation fails and the current version is not replaced

### Requirement: The release pipeline produces a complete update feed

The release workflow SHALL sign updater artifacts, generate `latest.json`, and publish a stable
latest release whose tag matches the Tauri application version.

#### Scenario: Publish a matching tag

- **WHEN** a `v0.2.0` tag is pushed and the Tauri version is `0.2.0`
- **THEN** the release contains installers, signatures and a `latest.json` for Windows and Linux

#### Scenario: Tag and version differ

- **WHEN** the tag does not match the Tauri version
- **THEN** the release job fails before uploading a misleading update feed