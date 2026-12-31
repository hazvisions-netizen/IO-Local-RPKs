# Trains 1.5.0

Current reviewed hosted RPK for Lens. Package ID: `local.haz.trains`.

- Adds an explicit Crown-menu speech search for station and route queries using only `iolocal.listen`.
- Uses the transcript only as a search query; Crown press cancels listening, and final, denied, unavailable and app-stop paths shut it down.
- Keeps the existing origin picker, route destination, visible Back navigation and favourites.

- [App setup and usage](../../../apps/trains/README.md)
- SHA-256: see `SHA256SUMS.txt`

The package contains only `manifest.json` and `main.js`. Add the Darwin token through Lens setup after installing; no provider credential is included. The emulator uses synthetic data and does not prove Lens permission or physical-glasses behavior.
