#!/bin/sh
# Installs the pen rule for the account that invoked sudo, then reloads udev.
#
#   sudo packaging/udev/install.sh
#
# Unplugging and replugging the tablet, or power-cycling its Bluetooth, is still needed:
# udev only re-applies ownership when the device node is created.
set -eu

owner=${SUDO_USER:-$(id -un)}
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
target=/etc/udev/rules.d/99-folio-pen.rules
temporary=$(mktemp)

sed "s/@OWNER@/$owner/g" "$here/99-folio-pen.rules" >"$temporary"
install -Dm644 "$temporary" "$target"
rm -f "$temporary"

udevadm control --reload-rules
udevadm trigger --action=change --subsystem-match=input

echo "installed $target for $owner"
echo "unplug and replug the tablet, or power-cycle its Bluetooth, then check:"
echo "  ls -l /dev/input/by-path/ | grep -i pen"
echo "  ls -l /dev/input/by-path/ | grep -i pad"
