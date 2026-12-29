# Automatic updates

Windows and AppImage builds use the Tauri updater plugin. A production build checks the GitHub Releases feed once at
launch, and the `Updates` toolbar action checks on demand. An available version is shown in a small
card. Nothing is installed until the user selects `Install and restart`.

## What the user gets

- Windows: the signed NSIS installer is downloaded, verified and installed with a passive progress
  window. The installer exits Folio to replace it, then Folio starts again.
- Linux: the AppImage updates in place. DEB and RPM installations update through their package
  manager. Flatpak installations update through the signed Folio Flatpak repository at
  `https://laguill.github.io/folio/`. Folio requests an update through the Flatpak portal at
  launch and monitors new deployments while open. The system can ask for consent. Updates
  become active on next launch, preserving open notes. The Updates action retries through
  the same portal. If permissions change, use the desktop software manager.
- Offline or a failed feed: writing continues. The automatic check is silent, and the manual check
  reports the error in the status line.

## Trust model

Every updater artifact is signed with a minisign key. The public key is in
`apps/desktop/src-tauri/tauri.conf.json`. The private key is not in the repository. The updater
refuses an artifact whose signature does not match the configured public key.

This signature does not replace Windows Authenticode signing. SmartScreen can still warn on the
first manual install, and on a later install if the binary has no reputation.

## One-time setup

Generate a key pair with the Tauri CLI and store both files outside the repository:

```bash
mkdir -p ~/.config/folio
apps/desktop/node_modules/.bin/tauri signer generate \
  --write-keys ~/.config/folio/folio-updater.key \
  --password "$(cat ~/.config/folio/updater-password.txt)"
```

The command writes `~/.config/folio/folio-updater.key` and
`~/.config/folio/folio-updater.key.pub`. Back up the private key and password offline. Losing either
one prevents updates for every build that trusts the corresponding public key.

Add these repository secrets under **Settings > Secrets and variables > Actions**:

| Secret | Value |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Full contents of `folio-updater.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | The password used to generate the key |
| `FLATPAK_GPG_PRIVATE_KEY` | ASCII-armored private key that signs the Flatpak OSTree repository |
| `FLATPAK_GPG_KEY_ID` | Fingerprint of that key |

The public Flatpak key is committed at `packaging/flatpak/folio-repo.gpg`; the `.flatpakrepo` file
contains the same key so clients verify every commit. The Flatpak build happens in the Linux release
job after the `.deb`, uploads `Folio_<version>_x86_64.flatpak` to the draft release, and the publish
job pushes the signed OSTree repository to the `gh-pages` branch, served by GitHub Pages. Back up the
Flatpak private key offline like the Tauri key; if it is lost, generate a replacement and publish a
new `.flatpakrepo` and public key.

With GitHub CLI and a token that has the `secrets` permission:

```bash
gh secret set TAURI_SIGNING_PRIVATE_KEY --repo laguill/folio \
  < ~/.config/folio/folio-updater.key
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --repo laguill/folio \
  < ~/.config/folio/updater-password.txt
```

A token without the Actions secrets permission returns HTTP 403. In that case, add the two secrets in
the GitHub web UI.

## Publishing a version

1. Choose the new version and run the version script. It updates `tauri.conf.json`,
   `package.json`, `Cargo.toml` and the `folio-app` entry in `Cargo.lock`, refuses if the four
   files disagree, and prints the matching tag:

   ```bash
   VERSION=0.4.0
   scripts/bump-version.sh "$VERSION"
   ```

2. Commit the change and tag it with the same value prefixed by `v`:

   ```bash
   git tag "v$VERSION"
   git push origin "v$VERSION"
   ```

3. The release workflow refuses a tag that differs from the Tauri version. It builds both platforms,
   signs the updater artifacts, uploads them and generates `latest.json`. On Linux it also builds
   the Flatpak from the new `.deb`, exports it into the signed `gh-pages` Flatpak repository and
   uploads the bundle to the draft release.
4. The publish job pushes the repository and marks the release as the latest stable release. The
   app reads:

   `https://github.com/laguill/folio/releases/latest/download/latest.json`

   and Flatpak clients read `https://laguill.github.io/folio/repo/`.

The workflow keeps the release as a draft while both platform jobs upload. A draft is not visible to
the updater, and a published release is not used until both uploads finish. Flatpak users
receive updates through the portal or their desktop software manager.

## Verification

- Before a release: `grep` the updater config and run the Rust and frontend gates.
- After a release: open the release and confirm it contains `latest.json`, the Windows NSIS
  installer and its `.sig`, the AppImage and its `.sig`, and `Folio_<version>_x86_64.flatpak`.
  Confirm `https://laguill.github.io/folio/repo/summary` is reachable and signed.
- Download `latest.json` and verify that `version` matches the tag and that `platforms` contains
  `windows-x86_64` and `linux-x86_64`.
- On an installed previous version, use `Updates` and confirm the new version appears. Do not test
  the updater against a hand-edited `latest.json` or a copied signature.
