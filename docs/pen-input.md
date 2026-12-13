# Pen input on Linux

Folio reads stylus pressure and tilt from Linux evdev because WebKitGTK reports a constant
`PointerEvent.pressure` to the canvas. Position still comes from pointer events; evdev only supplies
the axes the webview drops.

The reader recognises the reference stylus by vendor `28bd`, product `0935`, a device name containing
`Pen`, and the presence of `ABS_PRESSURE`, `ABS_TILT_X` and `ABS_TILT_Y`. Event numbers change across
boots and between USB and Bluetooth, so no node path is hard-coded.

## Install the udev rule

Without the rule the event node is `root:input` mode `660` and the app cannot open it. From the
repository root:

```bash
sudo install -Dm644 packaging/udev/60-folio-pen.rules /etc/udev/rules.d/60-folio-pen.rules
sudo udevadm control --reload-rules
sudo udevadm trigger --subsystem-match=input
```

Unplug and replug the pen, or reconnect it over Bluetooth. `TAG+="uaccess"` gives the user of the
active seat an ACL on the node; check it with `getfacl /dev/input/eventN` and look for your user.

## Verify the axes with evtest

Find the node and its ranges:

```bash
grep -A5 'Deco LW Pen' /proc/bus/input/devices
sudo evtest /dev/input/eventN
```

`evtest` lists `ABS_PRESSURE` with its `min` and `max`, then prints a stream while the pen moves.
Hover and press: `ABS_PRESSURE` must change, and tilting the stylus must change `ABS_TILT_X` and
`ABS_TILT_Y`. If those values vary here, Folio receives them too.

If `evtest` needs `sudo` but Folio does not, the ACL is working: `sudo evtest` opens the node as root,
while Folio uses the `uaccess` ACL. `uaccess` only applies to a local seat, so check the session with
`loginctl show-session "$XDG_SESSION_ID" -p Remote -p Type` if the ACL is missing.

## When the device is absent or unreadable

The reader logs one line at startup, either `no pen 28bd:0935 in /dev/input` or a permission message
naming this rule, then retries every two seconds. Folio keeps running and keeps using
`PointerEvent.pressure`, so a stroke is drawn with a constant width instead of failing or losing
input. The canvas only trusts an evdev sample that is under 50 ms old; after that it returns to the
pointer values. Reconnecting the pen is enough: the next scan picks it up.

On Windows the reader does not run; WebView2 delivers pressure and tilt through pointer events.
