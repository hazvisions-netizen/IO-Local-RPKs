# Trains 1.6.0

Current hosted RPK for Lens. Package ID: `local.haz.trains`.

- Adds optional Transitous open timetable data alongside the existing National Rail Darwin live board; Darwin remains the default.
- Uses Transitous MOTIS `/v1/geocode` and `/v6/stoptimes`, supports stop-name and direct destination filtering when returned stop sequences allow it, and labels real-time rows individually.
- Keeps Darwin's secure optional token, explicit press-started speech search, origin picker, route destination, Back navigation and favourites.

- [App setup and usage](../../../apps/trains/README.md)
- SHA-256: see `SHA256SUMS.txt`

The package contains only `manifest.json` and `main.js`. Add a Darwin token through Lens setup only when Darwin is selected. Transitous needs no token; its policy requires the whole app to be public under an OSI-approved licence before use beyond prototype testing. The emulator uses synthetic data and does not prove provider reachability, Lens permission behavior or physical-glasses behavior.
