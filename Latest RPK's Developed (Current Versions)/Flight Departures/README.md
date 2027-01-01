# Flight Departures 0.8.2

Hosted io-local RPK for Lens. App ID: `local.haz.flight-departures`.

- Converts nested Airportia destination objects to readable IATA/city labels rather than displaying `[object Object]`.
- Handles scheduled times nested inside departure objects and values represented as hour/minute fields.
- Adds a visible Gate column; it shows an em dash when the provider has no gate. Terminal remains alongside status when available.
- Truncates long status descriptions with an ellipsis and reserves space for terminal text, keeping the secondary line inside the destination column.
- Adds a press-started **Filter destination** speech action. It filters the departures already loaded on the glasses, makes no provider call, and can be cleared from the Crown menu.
- Reuses Airportia's MCP session between board refreshes. The first refresh performs the handshake; later refreshes use one tool call until the server expires the session.
- Keeps Aviationstack and the user-configured API Anything bridge available.
- Airport search and destination filter use separate explicit menu selections. Each listens for one speech result and stops on success, denial or timeout. Nearest-airport selection still requests one location fix only.
- Synthetic tests cover nested destination objects and scheduled times, local filter and clear actions, MCP session reuse and expiry recovery, and existing sensor flows.
- Lens permission behavior, Airportia live response shape, provider coverage and physical-glasses rendering still need device validation.
- Built from `apps/flight-departures/`; package contains only `manifest.json` and `main.js`. Provider credentials remain Lens secrets and are not embedded.
- Supersedes 0.8.1, archived under `apps/flight-departures/previous-versions/0.8.1/`.

SHA-256: see `SHA256SUMS.txt`.
