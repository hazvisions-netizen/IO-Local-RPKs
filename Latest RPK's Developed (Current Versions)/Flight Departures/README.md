# Flight Departures 0.1.0

Hosted io-local RPK for Lens. Enter an airport IATA code and an Aviationstack API key in the Lens setup form. The key is stored as a Lens secret and is not in the package.

The board uses the live Aviationstack timetable endpoint. Refresh interval is user-configurable from 60 to 600 seconds; a manual Crown press refreshes immediately. The provider's free tier is limited to 100 requests/month, so avoid leaving automatic refresh running continuously on that tier. Check provider plan access, current quota and data coverage for the airport before relying on it.

The package contains `manifest.json` and `main.js` only. It has not been installed on physical glasses.
