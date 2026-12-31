# Flight Departures 0.3.0

Hosted io-local RPK for Lens. Enter an airport code/name and an Aviationstack API key in the Lens setup form. The key is stored as a Lens secret and is not in the package.

The board uses the Aviationstack timetable endpoint, which requires Basic or higher. The app accepts an IATA code or an airport name/city, then resolves the name before fetching departures. The Crown airport menu switches among Heathrow, Gatwick, Orlando, Miami, Fort Lauderdale, Tampa, JFK, LaGuardia, and Newark. In this release, all entries still use Aviationstack and require a key. The refresh interval is user-configurable from 60 to 600 seconds. In-glasses voice search is not available through the current Lens hosted-app API; iPhone keyboard dictation may be used in the setup field.

The package contains `manifest.json` and `main.js` only. It has not been installed on physical glasses. The emulator fixture is synthetic and is not included in this package.
