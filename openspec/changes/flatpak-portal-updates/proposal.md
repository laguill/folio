## Why
The Flatpak build currently tells users to type a terminal command to install an update.

## What Changes
- Monitor signed Flatpak updates in the background and request installation through the system portal.
- Keep the running notebook open. Show a localized status for the next launch or a graphical fallback.

## Capabilities
### New Capabilities
- `flatpak-portal-updates`: automatic deployment through Flatpak.

## Impact
Linux shell, desktop update UI, tests and packaging guidance. No new sandbox permissions.
