# Trains 1.2.0

Current reviewed hosted RPK for Lens build `202612301754` or newer. Package ID: `local.haz.trains`.

- Fixed the emulator's app-populated station preview so Trains shows station choices instead of Home Control entities.
- Added visible action and favourites screens, a Back item, and a two-turn backwards Crown gesture for returning to the previous menu or board.
- Kept route/arrivals search, saved searches, and iPhone keyboard Dictation.

- [App setup and usage](../../../apps/trains/README.md)
- SHA-256: see `SHA256SUMS.txt`

The package contains only `manifest.json` and `main.js`. Add the Darwin token through Lens setup after installing; no provider credential is included. The emulator uses synthetic data and does not prove live National Rail connectivity or physical-glasses behavior.
