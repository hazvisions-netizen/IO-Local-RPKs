# Flight Departures 0.7.0

Hosted io-local RPK for Lens. App ID: `local.haz.flight-departures`.

- Adds Airportia as an optional credential-free source through its read-only MCP `airport_board` tool. The source is near-now only (up to 20 flights), refreshes about every 10 minutes, and is rate limited; automated bulk use is not allowed.
- Keeps Aviationstack and the user-configured API Anything bridge available.
- Voice search starts only from an explicit Crown menu selection, waits for speech text, and stops after completion, failure or timeout. The transcript is only an airport query.
- Nearest-airport selection requests one location fix and never starts a watcher. Airport changes during an active provider request queue a follow-up refresh for the latest airport.
- Denied, unavailable, empty and timed-out sensor outcomes are visible on the board even when old flight rows remain.
- Built from `apps/flight-departures/`; package contains only `manifest.json` and `main.js`. Provider credentials remain Lens secrets and are not embedded.
- The emulator and tests use synthetic provider and sensor fixtures. Lens build `392923`, Lens release `1.0 (202612302023)`, and io-local firmware `261231.0412` are distinct identifiers. Upstream still marks the sensor APIs as **Next build**; permissions, provider network access and physical-glasses rendering need device checks.
- Supersedes 0.6.0, archived under `apps/flight-departures/previous-versions/0.6.0/`.

SHA-256: see `SHA256SUMS.txt`.
