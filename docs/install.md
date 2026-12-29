# Installing Folio

Folio releases ship Windows installers and Linux packages. Tauri natively bundles `.deb`, `.rpm`,
`.AppImage` and Windows NSIS/MSI on Linux and Windows. Flatpak is not a native Tauri bundle target; the
repository provides a small per-user Flatpak wrapper around the published `.deb`.

## Published releases

Download the asset for your system from
[the latest release](https://github.com/laguill/folio/releases/latest).

### Debian and Ubuntu

```bash
sudo apt install ./Folio_0.3.0_amd64.deb
```

### Fedora and openSUSE

The release workflow now builds `Folio_<version>-1.x86_64.rpm` alongside the `.deb` and AppImage.
Install it with your package manager:

```bash
sudo dnf install ./Folio_0.3.0-1.x86_64.rpm      # Fedora
sudo zypper install ./Folio_0.3.0-1.x86_64.rpm   # openSUSE
```

The v0.3.0 release predates the RPM target; the next tagged release includes it.

### AppImage

```bash
chmod +x Folio_0.3.0_amd64.AppImage
./Folio_0.3.0_amd64.AppImage
```

The AppImage is the only Linux package that uses the built-in Tauri updater. DEB, RPM and Flatpak
installations use the system package manager. Folio requests Flatpak updates automatically.

### Flatpak, per-user, no root

The release workflow builds the Flatpak from the `.deb` it just produced, signs the repository, and
publishes it at `https://laguill.github.io/folio/`. Add the repository once, then install
through Flatpak:

```bash
flatpak remote-add --user --if-not-exists folio \
  https://laguill.github.io/folio/folio.flatpakrepo
flatpak install --user -y folio com.laguill.folio
```

Starting with 0.6.1, allow the system update prompt if shown. Updates take effect on the
next launch. For older builds, use your desktop software manager to update Folio once.

Launch it with:

```bash
flatpak run com.laguill.folio
```

For local packaging, requirements are `flatpak`, the Flathub remote, and the GNOME 51 runtime and
SDK:

```bash
flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
flatpak install --user -y flathub org.gnome.Platform//51 org.gnome.Sdk//51
packaging/flatpak/build.sh
```

The script downloads the published `.deb` for the version in
`apps/desktop/src-tauri/tauri.conf.json`, wraps the binary in a Flatpak on `org.gnome.Platform//51`,
and installs `com.laguill.folio` for the current user. The bundle is also written to
`dist/Folio_<version>_x86_64.flatpak`. Use `--no-install` to build it without installing. The Flatpak
needs home filesystem access for the user's own `.folio` files and device access for the evdev pen;
the udev rule for the stylus is still installed separately, see `docs/pen-input.md`.

## Building packages locally

Debian/Ubuntu build dependencies:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev libxdo-dev \
  libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

openSUSE/Fedora build dependencies (openSUSE names):

```bash
sudo zypper install -y webkitgtk4-devel gtk3-devel librsvg-devel xdotool-devel \
  libopenssl-devel libappindicator3-devel
```

Then build:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm --filter @folio/desktop exec tauri build --bundles rpm
# or: --bundles deb / appimage / "deb,rpm,appimage"
```

The Tauri CLI writes Linux packages under `apps/desktop/src-tauri/target/release/bundle/`.
