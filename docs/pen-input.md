# Pen input on Linux

Velka reads stylus pressure, tilt and position from Linux evdev because WebKitGTK reports a constant
`PointerEvent.pressure` to the canvas, and delivers pointer positions at about half the tablet rate.
The webview still owns the gesture: pointer events open and close a stroke. evdev supplies the axes
the webview drops and the extra samples inside each pointer interval.

The reader recognises the reference stylus by a device name containing `Pen` and the presence of
`ABS_PRESSURE`, `ABS_TILT_X` and `ABS_TILT_Y`. Over USB it also checks vendor `28bd` and product
`0935`; over Bluetooth the uhid node reports bus Bluetooth with zero vendor and product, so that
pair is accepted by name and axes alone. Event numbers change across boots and between USB and
Bluetooth, so no node path is hard-coded.

## Install the udev rule

Without the rule the event node is `root:input` mode `660` and the app cannot open it. From the
repository root:

```bash
sudo packaging/udev/install.sh
```

The script fills the rule with the account that invoked `sudo` and installs it as
`/etc/udev/rules.d/99-folio-pen.rules`. Unplug and replug the pen, or reconnect it over Bluetooth,
then check that the node belongs to you:

```bash
ls -l /dev/input/by-path/*Deco*
# crw-------. 1 alice input 13, 81 ... event17
```

Two details decide whether the rule applies at all:

- The file must sort after `60-input-id.rules`, which sets `ID_INPUT_TABLET`. A `60-` prefix runs
  before that property exists and the match silently fails.
- `TAG+="uaccess"` does not work here. systemd grants `uaccess` to sound, video, DRM and USB devices
  but never to `SUBSYSTEM=="input"`, by design: a seat-wide ACL on input would expose the keyboard.
  The tag is set and no ACL appears. `OWNER` is used instead, which is narrower: only this node,
  only this account.

Over Bluetooth the tablet is a `uhid` device with no `idVendor` attribute, so the rule matches on
`ID_INPUT_TABLET` and the device name rather than on vendor and product identifiers.

## Verify the axes with evtest

Find the node and its ranges:

```bash
grep -A5 'Deco LW Pen' /proc/bus/input/devices
sudo evtest /dev/input/eventN
```

`evtest` lists `ABS_PRESSURE`, `ABS_TILT_X` and `ABS_TILT_Y` with their `min` and `max`, then prints a
stream while the pen moves. Hover and press: `ABS_PRESSURE` must change, and tilting the stylus must
change the two tilt axes. On the reference device the ranges are `0..8191` for pressure and
`-127..127` for each tilt axis.

If `evtest` needs `sudo` but Velka does not, the ownership rule is working: `sudo evtest` opens the
node as root, while Velka opens it as your account.

## How positions are densified

The tablet emits about 150 samples per second; the webview delivers pointer moves at about 50 to 60.
Samples that arrive between two pointer moves are kept in a small buffer, and `resample.ts` places
each one inside the interval using the two pointer positions as anchors. The compositor maps the
tablet onto the page with an affine transform, so two anchors recover that transform locally: no
calibration step and no screen geometry in the Rust crate. A sample is clamped to its interval, so a
late arrival can never draw outside the segment the pointer travelled.

## When the device is absent or unreadable

The reader logs one line at startup, either `no pen 28bd:0935 in /dev/input` or a permission message
naming this rule, then retries every two seconds. Velka keeps running and keeps using
`PointerEvent.pressure`, so a stroke is drawn with a constant width instead of failing or losing
input. The canvas only trusts an evdev sample that is under 50 ms old; after that it returns to the
pointer values, and no intermediate points are added. Reconnecting the pen is enough: the next scan
picks it up.

## Pressure response

New samples pass through a response inspired by [allient/folio](https://github.com/allient/folio):
contact at or below an activation threshold is treated as hover and stored as zero, the rest is
rescaled and passed through a curve. The toolbar exposes the profile (Soft 0.03, Balanced 0.08,
Firm 0.16) and the curve (Linear, Exponential, Logarithmic, S-curve); the default is Balanced with
Exponential and the choice is kept in local storage. Mouse input keeps the neutral 0.5 pressure so
its stroke width stays unchanged. Existing points keep the pressure already stored in the page.

The pen node also emits press and release edges for `BTN_STYLUS` and `BTN_STYLUS2`; the separate
tablet pad node and the express keys are covered in `docs/tablet-buttons.md`.

On Windows the reader does not run; WebView2 delivers pressure and tilt through pointer events.
