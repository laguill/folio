# Automatic updates

Folio uses the Tauri updater plugin. A production build checks the GitHub Releases feed once at
launch, and the `Updates` toolbar action checks on demand. An available version is shown in a small
card. Nothing is installed until the user selects `Install and restart`.

## What the user gets

- Windows: the signed NSIS installer is downloaded, verified and installed with a passive progress
  window. The installer exits Folio to replace it, then Folio starts again.
- Linux: the AppImage updates in place. DEB, RPM and Flatpak installations do not become
  self-updating; install the AppImage to use the updater, or update through the package manager or
  `flatpak update`.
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
   signs the updater artifacts, uploads them and generates `latest.json`.
4. The publish job marks the release as the latest stable release. The app reads:

   `https://github.com/laguill/folio/releases/latest/download/latest.json`

The workflow keeps the release as a draft while both platform jobs upload. A draft is not visible to
the updater, and a published release is not used until both uploads finish.

## Verification

- Before a release: `grep` the updater config and run the Rust and frontend gates.
- After a release: open the release and confirm it contains `latest.json`, the Windows NSIS
  installer and its `.sig`, and the AppImage and its `.sig`.
- Download `latest.json` and verify that `version` matches the tag and that `platforms` contains
  `windows-x86_64` and `linux-x86_64`.
- On an installed previous version, use `Updates` and confirm the new version appears. Do not test
  the updater against a hand-edited `latest.json` or a copied signature.