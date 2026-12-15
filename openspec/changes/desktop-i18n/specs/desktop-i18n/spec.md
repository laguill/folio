# Spec Delta

## Purpose

Defines how the desktop shell selects, persists and applies its display language without changing the
writing surface or the page format.

## ADDED Requirements

### Requirement: The shell supports English and French

The app SHALL provide complete English and French message catalogs. On first launch it SHALL use
French when the system language is French and English otherwise. A saved locale SHALL take precedence
over the system language.

#### Scenario: First launch on a French system

- **WHEN** no locale has been saved and the system language is `fr-FR`
- **THEN** the shell renders in French

#### Scenario: First launch on an unsupported system language

- **WHEN** no locale has been saved and the system language is `de-DE`
- **THEN** the shell renders in English

#### Scenario: Restart with a saved locale

- **WHEN** the writer previously selected French and the system language is English
- **THEN** the shell renders in French

### Requirement: The writer can change language without restarting

The shell SHALL provide a language selector with English and French endonyms. Changing it SHALL
immediately update visible app-authored text and accessibility labels, SHALL update the document
language, and SHALL persist the choice for the next launch.

#### Scenario: Switch from English to French

- **WHEN** the writer selects `Français` in the language selector
- **THEN** the actions, toolbar, status and update card render in French without an app restart

#### Scenario: Change language while a status is visible

- **WHEN** a save, folder, shape or update status is visible and the writer changes language
- **THEN** the same status is rendered in the newly selected language

#### Scenario: The locale cannot be persisted

- **WHEN** the writer changes language but the preference write fails
- **THEN** the new language remains active for the session and the error is reported

### Requirement: App-authored shell text is localized

All visible app-authored labels, tooltips, statuses, colour names, shape names, update messages and
native folder-picker titles SHALL come from the active message catalog. Dynamic values SHALL use
interpolation, and stroke counts SHALL use the active language's plural rules. Release notes and
low-level backend or operating-system diagnostics SHALL remain verbatim.

#### Scenario: Open the French shell

- **WHEN** the app renders in French
- **THEN** no app-authored English label remains in the header, toolbar, canvas accessibility label,
  status line or update card

#### Scenario: Report a stroke count

- **WHEN** the writer opens a page containing one stroke or several strokes
- **THEN** the status uses the correct singular or plural form in the active language

#### Scenario: Show external update notes

- **WHEN** an update includes release notes
- **THEN** the notes are displayed unchanged while the surrounding update actions are localized

### Requirement: Locale preference is local and safe

The selected locale SHALL be stored with the existing machine-local preferences, outside the page
file. Existing settings without a locale SHALL remain readable. Invalid locale values SHALL fall back
to system detection, and malformed settings SHALL NOT be overwritten.

#### Scenario: Read settings written by an older version

- **WHEN** `settings.json` contains a default folder but no locale
- **THEN** the default folder is preserved and the locale comes from system detection

#### Scenario: Read an unsupported locale value

- **WHEN** `settings.json` contains an unsupported locale
- **THEN** the app falls back to system detection and remains usable

#### Scenario: Preserve malformed settings

- **WHEN** the settings file cannot be parsed and the writer changes language
- **THEN** the app reports the problem and leaves the malformed file untouched

### Requirement: Localization stays outside the ink path

Changing language SHALL NOT reinitialize the canvas, alter pointer handlers, move pointer samples into
React state, or change page geometry and stroke data.

#### Scenario: Draw after changing language

- **WHEN** the writer changes language and draws a stroke
- **THEN** the stroke follows the existing imperative canvas path and is saved with the same format

#### Scenario: Change language while the page has ink

- **WHEN** the page already contains strokes and the writer changes language
- **THEN** the existing ink remains unchanged