# Flight Departures 0.7.1

Hosted io-local RPK for Lens. App ID: `local.haz.flight-departures`.

- Reuses Airportia's Streamable HTTP MCP session between departures refreshes. After the initial handshake, normal refreshes make one `airport_board` tool call instead of another initialization round trip. Expired sessions recover with one new handshake.
- Keeps Aviationstack and the user-configured API Anything bridge available.
- Voice search starts only from an explicit Crown menu selection, waits for speech text, and stops after completion, failure or timeout. The transcript is only an airport query.
- Nearest-airport selection requests one location fix and never starts a watcher. Airport changes during an active provider request queue a follow-up refresh for the latest airport.
- The emulator and tests use synthetic provider and sensor fixtures. Lens and physical-glasses behavior still needs device checks.
- Built from `apps/flight-departures/`; package contains only `manifest.json` and `main.js`. Provider credentials remain Lens secrets and are not embedded.
- Supersedes 0.7.0, archived under `apps/flight-departures/previous-versions/0.7.0/`.

SHA-256: see `SHA256SUMS.txt`.
