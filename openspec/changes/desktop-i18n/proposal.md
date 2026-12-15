# Proposal

## Why

Folio's desktop interface is currently hard-coded in English. A French-speaking writer cannot use the
app in the language of the rest of their system, and every new label increases the cost of adding a
language. The UI needs a small, typed localization layer that covers the whole shell without touching
the latency-sensitive canvas.

## What Changes

- Add English and French message catalogs with typed keys, interpolation and pluralization.
- Detect the operating system language on first launch, use English for unsupported languages, and
  provide a language selector in the shell.
- Persist the selected locale in the existing local preferences file, with a browser fallback for the
  web preview. The page format does not change.
- Localize all app-authored UI: actions, toolbar labels, colour and shape names, statuses, update
  messages, accessibility labels and native folder-picker titles.
- Re-render the current status in the new language when the writer changes locale, without restarting
  the app or reinitializing the canvas.
- Keep release notes and low-level operating-system or backend diagnostics verbatim. They are external
  technical content, not part of the message catalogs.

## Capabilities

### New Capabilities

- `desktop-i18n`: locale detection, language selection and persistence, localized shell messages, and
  the boundary between localization and the ink path.

### Modified Capabilities

None.

## Impact

- `apps/desktop/src`: new i18n module and EN/FR catalogs, localized App and UpdateCard, language
  selector, locale-aware status messages, tests and browser smoke coverage.
- `apps/desktop/src-tauri`: the existing preferences structure gains an optional locale and a command
  to update it. Existing settings files remain readable and malformed files are still never
  overwritten.
- `apps/desktop/package.json` and `pnpm-lock.yaml`: add `i18next` and `react-i18next` (both MIT).
- `docs/` and `README.md`: document supported languages, detection, fallback and language selection.
- No change to `folio-core`, the page format, pointer sampling, canvas rendering or update signatures.