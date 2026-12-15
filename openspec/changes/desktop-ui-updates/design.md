# Design

## Context

The app owns a full-window canvas whose latency matters more than visual effects. Aceternity UI is a
set of React components built around Tailwind CSS and Motion. Folio does not use Tailwind, and a
global CSS reset is unnecessary for two decorative surfaces. The updater needs a trusted signature
and a stable release feed before it can replace an installed build.

## Goals / Non-Goals

**Goals:** a polished shell inspired by Aceternity UI, an update check at launch, user-controlled
installation with progress, and a release pipeline that produces signed updater metadata.

**Non-Goals:** a landing page, a design-system migration, silent forced updates, delta updates, beta
channels, code-signing certificates for Windows or macOS, and automatic migration of Linux DEB
installations.

## Decisions

### Adapt Aceternity components without Tailwind

`background-beams.tsx` and `hover-border-gradient.tsx` follow the published Aceternity component
structure and motion behaviour. Their Tailwind class names become Folio CSS classes, and the
existing `styles.css` remains the only stylesheet. This keeps the visual source recognizable and
avoids a second styling system or a global preflight reset.

The beams live in the header, not behind the pen path. The canvas remains an imperative 2D surface
with no React update per sample. The writing sheet is framed by CSS, but its pointer coordinates and
rendering code do not change.

Alternative rejected: install the whole Aceternity and Tailwind stack. It adds a large dependency and
a global reset for two components, while the app already has a working visual token system.

### Check automatically, install on request

The app checks once after launch in production builds, and the toolbar has a manual `Updates` action.
An available update appears in a non-blocking card with version, notes, progress, and two actions:
`Install and restart` or `Later`. A failed background check stays silent; a failed manual check is
reported in the status line. There is no forced update and no automatic restart.

The JavaScript API is reached through `withGlobalTauri`: `window.__TAURI__.updater.check()` returns an
update object and `downloadAndInstall()` downloads it. `window.__TAURI__.process.relaunch()` restarts
the app. Keeping this in `folio.ts` preserves the existing no-Tauri-npm-package approach.

Alternative rejected: a custom backend update command. The plugin already owns signatures,
verification, download and installation; wrapping it would duplicate a security-sensitive flow.

### The release feed is GitHub Releases

The updater endpoint is `https://github.com/laguill/folio/releases/latest/download/latest.json`.
`tauri-action` writes the platform entries and signatures. `createUpdaterArtifacts` produces `.sig`
files, and the release job receives the private key and password from GitHub Actions secrets.

Releases become stable and latest so the endpoint resolves. The previous `--prerelease --latest=false`
flags are removed. A tag check compares `github.ref_name` with the Tauri version, so a `v0.2.0` tag
cannot publish a `0.1.0` updater feed.

The desktop version moves to `0.2.0` because this is the first update-capable build. The private key is
generated locally and is never written to the repository. It must be copied into the repository
secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; without them the
release job cannot sign an update.

Alternative rejected: a separate update server or a long-lived GitHub token in the app. The app only
reads public release assets, and the static feed needs no account or secret at runtime.

## Risks / Trade-offs

- A lost private key prevents future updates for installed builds. The key and password need an
  offline backup before the first updater release.
- Windows binaries remain unsigned at the OS level, so SmartScreen can still warn on first install.
  The updater signature only proves that the update came from the holder of the Tauri key.
- Linux DEB installs do not become self-updating; the updater path is aimed at AppImage. The UI should
  report an unsupported installer rather than silently claiming success.
- A stable `latest.json` and a Windows/Linux matrix must be produced by the same release. A missing
  platform entry makes the updater reject the whole feed.