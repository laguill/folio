#!/bin/sh
# Build and install a per-user Flatpak from the published .deb for the current app version.
#
#   packaging/flatpak/build.sh              # build and install for the current account
#   packaging/flatpak/build.sh --no-install # build the bundle only
#
# Flatpak is not a native Tauri bundle target. This script wraps the official Debian binary in a
# Flatpak on the GNOME runtime, which already ships GTK 3 and WebKitGTK 4.1. It needs no root.
set -eu

here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
root=$(CDPATH= cd -- "$here/../.." && pwd)
version=$(python3 -c "import json; print(json.load(open('$root/apps/desktop/src-tauri/tauri.conf.json'))['version'])")
runtime_branch=${FOLIO_FLATPAK_RUNTIME:-51}
deb="Folio_${version}_amd64.deb"
url="https://github.com/laguill/folio/releases/download/v${version}/${deb}"
pinned_sha256="63b7ee90be7ebbbe8c234a3316a05cd3eaa6ba99f202ac34e91c5a156323b72d"

for tool in flatpak ar tar python3 curl; do
  command -v "$tool" >/dev/null 2>&1 || { echo "missing command: $tool" >&2; exit 1; }
done

if ! flatpak info "org.gnome.Platform//${runtime_branch}" >/dev/null 2>&1 \
  || ! flatpak info "org.gnome.Sdk//${runtime_branch}" >/dev/null 2>&1; then
  echo "install the runtime and SDK first:" >&2
  echo "  flatpak install --user -y flathub org.gnome.Platform//${runtime_branch} org.gnome.Sdk//${runtime_branch}" >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/deb" "$work/build" "$work/repo" "$root/dist"

echo "downloading ${deb}"
curl -fL --retry 3 -o "$work/${deb}" "$url"

if [ "$version" = "0.3.0" ]; then
  actual=$(sha256sum "$work/${deb}" | cut -d' ' -f1)
  if [ "$actual" != "$pinned_sha256" ]; then
    echo "checksum mismatch for ${deb}: $actual" >&2
    exit 1
  fi
fi

(
  cd "$work/deb"
  ar x "../${deb}"
  tar -xzf data.tar.gz
)

flatpak build-init "$work/build" com.laguill.folio org.gnome.Sdk org.gnome.Platform "${runtime_branch}"

flatpak build \
  --filesystem="$work/deb:ro" \
  --filesystem="$here:ro" \
  "$work/build" /bin/sh -c '
set -eu
debdir=$1
desktop=$2
install -Dm755 "$debdir/usr/bin/folio-app" /app/bin/folio-app
install -Dm644 "$debdir/usr/lib/Folio/gstreamer-1.0/libgsttauriasset.so" /app/lib/Folio/gstreamer-1.0/libgsttauriasset.so
install -Dm644 "$desktop/com.laguill.folio.desktop" /app/share/applications/com.laguill.folio.desktop
for size in 32x32 128x128 256x256@2; do
  install -Dm644 "$debdir/usr/share/icons/hicolor/$size/apps/folio-app.png" \
    "/app/share/icons/hicolor/$size/apps/com.laguill.folio.png"
done
' sh "$work/deb" "$here"

flatpak build-finish "$work/build" \
  --command=folio-app \
  --share=ipc \
  --share=network \
  --socket=wayland \
  --socket=fallback-x11 \
  --device=dri \
  --device=all \
  --filesystem=home

flatpak build-export "$work/repo" "$work/build"
bundle="$root/dist/Folio_${version}_x86_64.flatpak"
flatpak build-bundle "$work/repo" "$bundle" com.laguill.folio
echo "built $bundle"

if [ "${1:-}" != "--no-install" ]; then
  flatpak install --user -y --noninteractive --reinstall "$bundle"
  echo "installed com.laguill.folio; launch with: flatpak run com.laguill.folio"
fi
