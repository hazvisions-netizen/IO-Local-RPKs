# Flight Departures 0.6.0

Hosted io-local RPK for Lens. App ID: `local.haz.flight-departures`.

- Adds explicit, press-started airport voice search and one-time nearest-airport lookup using `iolocal.listen` and `iolocal.location`.
- Both permissions have separate Lens switches and start off. Crown airport selection remains available without them.
- Built from `apps/flight-departures/`; package contains only `manifest.json` and `main.js`. Provider credentials remain Lens secrets and are not embedded.
- The Lens release note and upstream guide disagree about sensor API availability. The current local synthetic test run has 7 passing and 4 failing checks; this update is being pushed as-is at the user's direction. Permission behavior and the failing assertions still need follow-up.
- The gallery screenshot is a synthetic emulator preview and does not simulate sensor permissions or live departures.
- Supersedes 0.5.0, archived under `apps/flight-departures/previous-versions/0.5.0/`.

SHA-256: see `SHA256SUMS.txt`.
