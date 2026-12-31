# Installing Velka

The instructions below apply to the first Velka release and later. Version
0.6.2 shipped as Folio. [Back up your Folio data](velka-migration.md) before
switching. Set `version` to the downloaded version without the `v` prefix.

Velka releases ship Windows installers and Linux packages. Tauri natively bundles `.deb`, `.rpm`,
`.AppImage` and Windows NSIS/MSI on Linux and Windows. Flatpak is not a native Tauri bundle target; the
repository provides a small per-user Flatpak wrapper around the published `.deb`.

## Published releases

Download the asset for your system from
[the latest release](https://github.com/laguill/velka/releases/latest).

### Debian and Ubuntu

```bash
sudo apt install ./Velka_${version}_amd64.deb
```

### Fedora and openSUSE

The release workflow now builds `Velka-<version>-1.x86_64.rpm` alongside the `.deb` and AppImage.
Install it with your package manager:

```bash
sudo dnf install ./Velka-${version}-1.x86_64.rpm      # Fedora
sudo zypper install ./Velka-${version}-1.x86_64.rpm   # openSUSE
```

The v0.3.0 release predates the RPM target; the next tagged release includes it.

### AppImage

```bash
chmod +x Velka_${version}_amd64.AppImage
./Velka_${version}_amd64.AppImage
```

The AppImage is the only Linux package that uses the built-in Tauri updater. DEB, RPM and Flatpak
installations use the system package manager. Velka requests Flatpak updates automatically.

### Flatpak, per-user, no root

The release workflow builds the Flatpak from the `.deb` it just produced, signs the repository, and
publishes it at `https://laguill.github.io/velka/`. Add the repository once, then install
through Flatpak:

```bash
flatpak remote-add --user --if-not-exists velka \
  https://laguill.github.io/velka/velka.flatpakrepo
flatpak install --user -y velka com.laguill.velka
```

Allow the system update prompt if shown. Updates take effect on the next launch.
Folio uses a separate Flatpak ID and requires the migration described above.

Launch it with:

```bash
flatpak run com.laguill.velka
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
and installs `com.laguill.velka` for the current user. The bundle is also written to
`dist/Velka_<version>_x86_64.flatpak`. Use `--no-install` to build it without installing. The Flatpak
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
pnpm --filter @velka/desktop exec tauri build --bundles rpm
# or: --bundles deb / appimage / "deb,rpm,appimage"
```

The Tauri CLI writes Linux packages under `apps/desktop/src-tauri/target/release/bundle/`.
