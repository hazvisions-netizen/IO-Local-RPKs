# Flight Departures 0.5.0

Hosted io-local RPK for Lens. Choose a common airport from the Lens app-filled quick picker or type an airport name or IATA code. Use Aviationstack or a user-hosted API Anything HTTPS service, including a direct user-entered Tailscale address in Lens build 202612301754 or newer.

The picker returns IATA codes and leaves the text field available for airports outside its curated list. Speech-to-text remains unavailable in the released Lens build matrix. The emulator shows synthetic departures and a synthetic airport list; it does not contact an API Anything service or run Lens offer callbacks.

Aviationstack and API Anything credentials are declared as Lens secrets and are not embedded in this package. The only fixed internet host is api.aviationstack.com; API Anything uses the user's exact address setting.

No physical glasses test was performed.
