# Trains 1.4.0

Current reviewed hosted RPK for Lens build `202612301754` or newer. Package ID: `local.haz.trains`.

- Added a visible top-right Back button on station boards. Crown up from the first train focuses it; Crown press opens the origin picker.
- Changing origin keeps the current destination for route searches.
- Kept the visible action and favourites menus, double-back Crown gesture, and app-scoped synthetic station fixture.

- [App setup and usage](../../../apps/trains/README.md)
- SHA-256: see `SHA256SUMS.txt`

The package contains only `manifest.json` and `main.js`. Add the Darwin token through Lens setup after installing; no provider credential is included. The emulator uses synthetic data and does not prove live National Rail connectivity or physical-glasses behavior.
