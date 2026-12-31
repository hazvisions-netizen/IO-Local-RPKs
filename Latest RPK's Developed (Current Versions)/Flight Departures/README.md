# Flight Departures 0.4.0

Hosted io-local RPK for Lens. Choose Aviationstack or a user-hosted API Anything HTTPS service in Lens setup. The Crown menu switches airports; each refresh uses the selected source.

Aviationstack requires its API key and a plan with timetable access. API Anything requires a user-owned HTTPS bridge address, its bearer token, and a configured read operation that returns departure records. Use a trusted HTTPS address reachable through the home LAN or Tailscale subnet route; direct Tailscale 100.x addresses are not accepted by current Lens policy. API Anything does not guarantee Heathrow data access or bypass site terms. Provider credentials are Lens secrets and are not in this package.

The package contains `manifest.json` and `main.js` only. Emulator data is synthetic. It has not been installed on physical glasses.
