# Trains 1.1.0

Current reviewed hosted RPK for Lens build `202612301754` or newer. Package ID: `local.haz.trains`.

- Phone setup offers a common station picker and separate origin/destination selectors.
- The connection action checks the configured query against National Rail and reports status in Lens setup.
- Manual station and route search remains available.

- [App setup and usage](../../../apps/trains/README.md)
- SHA-256: see `SHA256SUMS.txt`

The package contains only `manifest.json` and `main.js`. Add the Darwin token through Lens setup after installing; no provider credential is included in the RPK. Emulator preview data is synthetic, and physical-glasses behavior has not been verified.
