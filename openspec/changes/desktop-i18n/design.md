# Design

## Context

The desktop shell is a React tree around an imperative canvas. `App.tsx` owns the toolbar, status line
and update card, while `Paper` owns pointer input and rendering. User-facing strings are currently
literals in `App.tsx`, `update-card.tsx`, `shapes.ts` and the frontend half of `folio.ts`.

Machine-local preferences already live in `settings.json` under the app configuration directory. The
Rust `Preferences` struct is written with a read-before-write guard, so a malformed file is reported
and never replaced. The web build has no Tauri preference store.

## Goals / Non-Goals

**Goals:**

- One typed source of truth for every app-authored EN/FR message.
- Immediate language switching, including the currently displayed status.
- Safe persistence in the existing preferences file, with a web fallback.
- No change to the canvas, page format or update flow.

**Non-Goals:**

- Additional languages, right-to-left layout, locale-specific date formats or translated release notes.
- Translation of backend and operating-system diagnostics.
- A language-specific route, a remote translation service or runtime catalog downloads.

## Decisions

### Use i18next with typed bundled catalogs

`i18next` and `react-i18next` provide interpolation, plural rules and React subscriptions without a
custom implementation. Both are MIT-licensed. Catalogs are bundled TypeScript modules, so there is no
network request and no asynchronous resource loading in the writing path.

`src/i18n.ts` initializes one instance with `fallbackLng: "en"`, `supportedLngs: ["en", "fr"]`,
`interpolation.escapeValue: false` (React already escapes) and bundled resources. A small
`detectLocale(languages)` helper maps `fr`, `fr-FR`, `fr-CA` and other French tags to `fr`, and maps
every unsupported tag to `en`. `resolveLocale(saved, languages)` gives a valid saved locale priority
over detection.

`src/locales/en.ts` exports the reference catalog. `fr.ts` is typed as the same shape so a missing or
extra key fails TypeScript. An `i18next.d.ts` module augmentation types `t()` keys from the English
catalog. A catalog parity test also checks the runtime key sets, because type inference alone does not
protect dynamically assembled keys.

Alternative rejected: a hand-written context and dictionary. It would avoid two dependencies but
would need its own interpolation, plural rules, key typing and subscription behavior for a small gain
in bundle size.

### Store status as a message descriptor

The status line must survive a language switch without keeping stale translated text. `App.tsx` will
store a discriminated `StatusMessage`:

- a message key plus optional interpolation values,
- a recognized shape kind, rendered with the localized shape name, or
- raw external text for backend and operating-system errors.

Rendering resolves the descriptor through `t()`. The `Paper` callback only stores a shape kind, so it
does not need a translation function captured in the canvas effect. Pluralized statuses use
`t("status.opened", { count })` and the catalog's `_one` / `_other` keys.

Alternative rejected: storing the already translated string. It is simpler, but a language switch
would leave the previous status in the old language until the next action.

### Keep the canvas outside React localization state

`useTranslation()` subscribes the shell to language changes. `Paper` remains instantiated once by the
existing effect and receives no locale prop. Language switching does not call `setPage`, change canvas
dimensions or add pointer state. Shape labels move out of `shapes.ts` into the catalogs; the geometry
module keeps only shape identifiers and math.

### Persist locale with existing preferences

Rust `Preferences` gains `#[serde(default)] locale: Option<String>`. A string is intentional: an
unknown value written by a future version must not make the whole settings file unreadable. The
frontend validates it with `isLocale()` and falls back to detection. `set_locale` accepts only `en` or
`fr`, reads the existing preferences first, updates only `locale`, and writes through the existing
safety guard. `set_default_folder` continues to preserve the locale because both commands mutate the
same struct.

The frontend `SavePreferences` type gains `locale: string | null`. `saveLocale()` calls the new Tauri
command on desktop. In the web preview, `loadPreferences()` reads `folio.locale` from `localStorage`
and `saveLocale()` writes it there. The selector changes language immediately, then persists it; a
failed write is reported but does not roll back the active session language.

At startup, i18next uses system detection immediately, then `loadPreferences()` applies a valid saved
locale. This avoids blocking the first paint on a Tauri call. The `languageChanged` event updates
`document.documentElement.lang`.

Alternative rejected: store locale only in `localStorage`. It would work in both shells, but it would
split machine-local preferences across two stores and bypass the existing malformed-settings guard.

### Localize by component ownership

`App.tsx` owns shell labels, native dialog titles, colour names and statuses. `UpdateCard` uses
`useTranslation()` directly and keeps its current props. The language selector is a native `<select>`
in the header actions, with `English` and `Français` as endonyms and a localized accessible name.
`folio.ts` keeps its public API and returns the locale with the other preferences.

## Risks / Trade-offs

- A saved locale can replace the detected language just after first paint → keep detection synchronous
  and apply the saved value as soon as preferences resolve; no canvas work is repeated.
- A dynamically built key can escape TypeScript's checks → centralize key construction and test EN/FR
  key parity plus rendered French labels.
- A raw backend error remains in English → keep it verbatim as diagnostic detail, as specified, while
  all app-authored status text around it is localized.
- The extra dependencies increase the frontend bundle → import only the i18next core and React
  binding, bundle catalogs locally, and keep the existing build gate.
- A locale write can fail on malformed settings → reuse the existing read-before-write guard and keep
  the newly selected language active for the session.

## Migration Plan

No page migration is needed. `settings.json` gains an optional `locale` field; older files deserialize
with `None`, and older app versions ignore the unknown field when reading a newer file. Deploy the
frontend and desktop command together. Rollback is a normal application rollback: the extra settings
field is harmless and no user page changes.

## Open Questions

None.