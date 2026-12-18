# Proposal

## Why

A Bluetooth-connected Deco LW Pen reports zero vendor and product identifiers through uhid, so the
reader rejected it and fell back to the constant pointer pressure. The pressure response also had a
single linear mapping, while the reference application [allient/folio](https://github.com/allient/folio)
uses an activation threshold and selectable response curves to make a stylus feel useful across
light and firm writing.

## What Changes

- Accept the reference pen on Bluetooth (zero vendor and product on the Bluetooth bus) as well as
  over USB, still requiring the pen name and pressure plus both tilt axes.
- Add a pure pressure response module with the Soft, Balanced and Firm activation thresholds and the
  Linear, Exponential, Logarithmic and S-curve presets, defaulting to Balanced with Exponential.
- Apply the response to evdev and pointer pen pressure, keep the neutral mouse width, and offer
  profile and curve selectors in the toolbar, persisted locally.

## Capabilities

### New Capabilities

- `pressure-input`: stylus discovery over USB and Bluetooth, and the mapping from raw pressure to
  the stored point pressure.

## Impact

- `crates/folio-pen/src/device.rs`, `docs/pen-input.md`
- `apps/desktop/src/pressure.ts` (new), `paper.ts`, `App.tsx`, locales, tests
- No document format change; stored points keep their pressure field.
