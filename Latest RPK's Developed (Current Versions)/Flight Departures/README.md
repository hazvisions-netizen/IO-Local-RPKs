# Flight Departures 0.2.0

Hosted io-local RPK for Lens. Enter an airport IATA code and an Aviationstack API key in the Lens setup form. The key is stored as a Lens secret and is not in the package.

The board uses the Aviationstack timetable endpoint, which requires Basic or higher. The app accepts an IATA code or an airport name/city, then resolves the name before fetching departures. Refresh interval is user-configurable from 60 to 600 seconds; a manual Crown press refreshes immediately. Check plan access, current quota and airport coverage before relying on it.

The package contains `manifest.json` and `main.js` only. It has not been installed on physical glasses. The emulator fixture is synthetic and is not included in this package.
