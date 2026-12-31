# Trains 1.3.0

Current reviewed hosted RPK for Lens build `202612301754` or newer. Package ID: `local.haz.trains`.

- Added a glasses-side Change origin flow that keeps the current destination for route searches.
- The action and favourites menus are visible and support the two-turn backwards Crown gesture.
- The emulator uses app-scoped synthetic station choices instead of Home Control's entity fixture.

- [App setup and usage](../../../apps/trains/README.md)
- SHA-256: see `SHA256SUMS.txt`

The package contains only `manifest.json` and `main.js`. Add the Darwin token through Lens setup after installing; no provider credential is included. The emulator uses synthetic data and does not prove live National Rail connectivity or physical-glasses behavior.
