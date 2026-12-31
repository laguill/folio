#!/bin/sh
# Build the Flatpak from a local .deb and export it into a signed OSTree repository.
#
#   packaging/flatpak/build-repo.sh --deb Velka_X.Y.Z_amd64.deb --version X.Y.Z \
#     --repo path/to/repo --gpg-key KEY_ID --gpg-homedir path/to/gnupg \
#     [--bundle dist/Velka_X.Y.Z_x86_64.flatpak]
set -eu

runtime_branch=${VELKA_FLATPAK_RUNTIME:-51}
deb=""
version=""
repo=""
gpg_key=""
gpg_homedir=""
bundle=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --deb) deb=$2; shift 2 ;;
    --version) version=$2; shift 2 ;;
    --repo) repo=$2; shift 2 ;;
    --gpg-key) gpg_key=$2; shift 2 ;;
    --gpg-homedir) gpg_homedir=$2; shift 2 ;;
    --bundle) bundle=$2; shift 2 ;;
    *) echo "build-repo: unknown option: $1" >&2; exit 2 ;;
  esac
done

for value in "$deb" "$version" "$repo" "$gpg_key" "$gpg_homedir"; do
  if [ -z "$value" ]; then
    echo "build-repo: --deb, --version, --repo, --gpg-key and --gpg-homedir are required" >&2
    exit 2
  fi
done
if [ ! -f "$deb" ]; then
  echo "build-repo: deb not found: $deb" >&2
  exit 1
fi
deb="$(CDPATH= cd -- "$(dirname -- "$deb")" && pwd)/$(basename -- "$deb")"
if [ ! -d "$gpg_homedir" ]; then
  echo "build-repo: gpg home not found: $gpg_homedir" >&2
  exit 1
fi
for tool in flatpak ar tar sh; do
  command -v "$tool" >/dev/null 2>&1 || { echo "missing command: $tool" >&2; exit 1; }
done
if ! flatpak info "org.gnome.Platform//${runtime_branch}" >/dev/null 2>&1; then
  echo "missing runtime: org.gnome.Platform//${runtime_branch}" >&2
  exit 1
fi
if ! flatpak info "org.gnome.Sdk//${runtime_branch}" >/dev/null 2>&1; then
  echo "missing SDK: org.gnome.Sdk//${runtime_branch}" >&2
  exit 1
fi

here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/deb" "$work/build" "$repo"

(
  cd "$work/deb"
  ar x "$deb"
  tar -xzf data.tar.gz
)

flatpak build-init "$work/build" com.laguill.velka org.gnome.Sdk org.gnome.Platform "${runtime_branch}"

flatpak build \
  --filesystem="$work/deb:ro" \
  --filesystem="$here:ro" \
  "$work/build" /bin/sh -c '
set -eu
debdir=$1
desktop=$2
install -Dm755 "$debdir/usr/bin/velka-app" /app/bin/velka-app
install -Dm644 "$debdir/usr/lib/Velka/gstreamer-1.0/libgsttauriasset.so" /app/lib/Velka/gstreamer-1.0/libgsttauriasset.so
install -Dm644 "$desktop/com.laguill.velka.desktop" /app/share/applications/com.laguill.velka.desktop
for size in 32x32 128x128 256x256@2; do
  install -Dm644 "$debdir/usr/share/icons/hicolor/$size/apps/velka-app.png" \
    "/app/share/icons/hicolor/$size/apps/com.laguill.velka.png"
done
' sh "$work/deb" "$here"

flatpak build-finish "$work/build" \
  --command=velka-app \
  --share=ipc \
  --share=network \
  --socket=wayland \
  --socket=fallback-x11 \
  --device=dri \
  --device=all \
  --filesystem=home

# Git drops empty directories from the gh-pages repo; OSTree update-repo expects them.
mkdir -p "$repo/refs/remotes" "$repo/refs/mirrors" "$repo/tmp"

flatpak build-export \
  --gpg-sign="$gpg_key" \
  --gpg-homedir="$gpg_homedir" \
  --subject="Velka $version" \
  "$repo" "$work/build" master

flatpak build-update-repo \
  --gpg-sign="$gpg_key" \
  --gpg-homedir="$gpg_homedir" \
  --generate-static-deltas \
  --prune \
  --prune-depth=2 \
  "$repo"
rm -f "$repo/.lock"

if [ -n "$bundle" ]; then
  mkdir -p "$(dirname -- "$bundle")"
  flatpak build-bundle "$repo" "$bundle" com.laguill.velka master
  echo "built $bundle"
fi
