# Migrating from Folio to Velka

Velka succeeds Folio 0.6.2. Pages, notebooks,
annotations and reviewed text stay in their original formats. The internal
`.folio` extension and `folio-notebooks.json` filename are compatibility
formats, not the product name.

## Application packages

- The desktop package is named Velka and the executable is `velka-app`.
- The Flatpak ID is `com.laguill.velka`. It installs alongside the old
  `com.laguill.folio` package. This is an intentional compatibility boundary,
  not an automatic in-place update.
- New package files are named `Velka_<version>_*`.
- The update feed remains `https://github.com/laguill/velka/releases/latest/download/latest.json`.
- Existing notes and exported data are not moved or converted by the installer.

Both packages use their Tauri identifier to resolve the configuration and app
data directories. The transition build does not copy preferences or local page
files from the old identifier. A legacy preference fallback is the remaining
migration work before promoting this package to existing users. Flatpak's own
per-application data directory also differs. Test on a machine with the old app
before publishing the new installer.

## Transfer a library safely

1. Close both apps. Back up the entire working folder, including `page.folio`,
   `folio-notebooks.json` and `folio-pages/`. Keep these together. Also back
   up `settings.json` and `annotations/session.json` if present.
2. With the default paths, look for `com.laguill.folio` under `%APPDATA%`
   on Windows, or under `~/.config` and `~/.local/share` on Linux. For
   Flatpak, check `~/.var/app/com.laguill.folio/{config,data}/` instead.
3. Copy the library to a new, empty folder you own. In Velka choose that
   copy as the working folder. Reapply preferences and verify each notebook
   after restarting. Keep the originals and annotation backup. Do not copy
   old settings blindly: they may point at the original library.

## Repository and build

- GitHub redirects `https://github.com/laguill/folio` to `laguill/velka`.
- npm workspace packages are `@velka/desktop`; the Cargo package is
  `velka-app`. This avoids the unrelated public `velka` crate.
- Use `velka-cli` instead of `folio-cli` in scripts. Shared Rust crates remain
  `folio-core` and `folio-pen` for source compatibility.
- Local storage keys beginning with `folio.` and the `FOLIO_WATCH` variable
  stay unchanged in this transition.

## Installing the new Flatpak

Install the new remote from its `velka.flatpakrepo` file. The historical
`folio.flatpakrepo` alias is published under the new Pages path only.
Existing remotes pointing to `/folio/repo/` do not follow a GitHub repository rename.

```bash
flatpak remote-add --user --if-not-exists velka \
  https://laguill.github.io/velka/velka.flatpakrepo
flatpak install --user velka com.laguill.velka
```

Keep the old package until notes are exported and the new install is verified.
