#!/usr/bin/env bash
# Updates the four files that carry the Folio app version and checks that they agree.
# Usage: scripts/bump-version.sh X.Y.Z
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "usage: scripts/bump-version.sh X.Y.Z" >&2
  exit 2
fi
version="$1"
if ! [[ "$version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]; then
  echo "bump-version: invalid version: $version" >&2
  exit 2
fi

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
conf="$root/apps/desktop/src-tauri/tauri.conf.json"
pkg="$root/apps/desktop/package.json"
cargo="$root/apps/desktop/src-tauri/Cargo.toml"
lock="$root/apps/desktop/src-tauri/Cargo.lock"
for file in "$conf" "$pkg" "$cargo" "$lock"; do
  if [ ! -f "$file" ]; then
    echo "bump-version: missing file: $file" >&2
    exit 1
  fi
  if [ ! -w "$file" ]; then
    echo "bump-version: file is not writable: $file" >&2
    exit 1
  fi
done

read_conf() {
  sed -nE 's/^[[:space:]]*"version": "([^"]+)".*/\1/p' "$1" | head -n 1
}
read_cargo() {
  awk 'BEGIN{found=0} found==0 && /^version = "/{gsub(/^version = "|"$/, ""); print; exit}' "$1"
}
read_lock() {
  awk '/^name = "folio-app"$/{found=1; next} found && /^version = "/{gsub(/^version = "|"$/, ""); print; exit}' "$1"
}

current_conf="$(read_conf "$conf")"
current_pkg="$(read_conf "$pkg")"
current_cargo="$(read_cargo "$cargo")"
current_lock="$(read_lock "$lock")"
if [ -z "$current_conf" ] || [ -z "$current_pkg" ] || [ -z "$current_cargo" ] || [ -z "$current_lock" ]; then
  echo "bump-version: could not read the current version from all four files" >&2
  exit 1
fi
if [ "$current_conf" != "$current_pkg" ] || [ "$current_conf" != "$current_cargo" ] ||
  [ "$current_conf" != "$current_lock" ]; then
  echo "bump-version: versions disagree: tauri=$current_conf package=$current_pkg cargo=$current_cargo lock=$current_lock" >&2
  exit 1
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

sed -E "0,/\"version\": \"[^\"]*\"/s//\"version\": \"$version\"/" "$conf" > "$tmp/tauri.conf.json"
sed -E "0,/\"version\": \"[^\"]*\"/s//\"version\": \"$version\"/" "$pkg" > "$tmp/package.json"
awk -v target="$version" 'BEGIN{done=0} done==0 && /^version = "/{sub(/"[^"]*"/, "\"" target "\""); done=1} {print}' "$cargo" > "$tmp/Cargo.toml"
awk -v target="$version" '
  /^\[\[package\]\]/ { name = "" }
  /^name = "folio-app"$/ { name = "folio-app" }
  name == "folio-app" && /^version = "/ { sub(/"[^"]*"/, "\"" target "\""); name = "" }
  { print }
' "$lock" > "$tmp/Cargo.lock"

new_conf="$(read_conf "$tmp/tauri.conf.json")"
new_pkg="$(read_conf "$tmp/package.json")"
new_cargo="$(read_cargo "$tmp/Cargo.toml")"
new_lock="$(read_lock "$tmp/Cargo.lock")"
if [ "$new_conf" != "$version" ] || [ "$new_pkg" != "$version" ] ||
  [ "$new_cargo" != "$version" ] || [ "$new_lock" != "$version" ]; then
  echo "bump-version: validation failed, no file was written" >&2
  exit 1
fi

mkdir -p "$tmp/backup"
cp "$conf" "$tmp/backup/tauri.conf.json"
cp "$pkg" "$tmp/backup/package.json"
cp "$cargo" "$tmp/backup/Cargo.toml"
cp "$lock" "$tmp/backup/Cargo.lock"
restore() {
  cp "$tmp/backup/tauri.conf.json" "$conf" || true
  cp "$tmp/backup/package.json" "$pkg" || true
  cp "$tmp/backup/Cargo.toml" "$cargo" || true
  cp "$tmp/backup/Cargo.lock" "$lock" || true
}
if ! cp "$tmp/tauri.conf.json" "$conf" ||
  ! cp "$tmp/package.json" "$pkg" ||
  ! cp "$tmp/Cargo.toml" "$cargo" ||
  ! cp "$tmp/Cargo.lock" "$lock"; then
  restore
  echo "bump-version: write failed, original files restored" >&2
  exit 1
fi
printf 'bump-version: %s -> %s\ntag: v%s\n' "$current_conf" "$version" "$version"
