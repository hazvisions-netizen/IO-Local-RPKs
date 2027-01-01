# RainWatch 1.0.0

Local testing package for Lens io-local hosted RPKs. Not published.

- Added current conditions, estimated rain start/stop, intensity, a four-step 60-minute graph and scrollable hourly forecast.
- Added one-shot Lens location, configured place/coordinates, and explicit Crown-started voice location search.
- Added an opt-in Lens `iolocal.notice` rain notice with configurable lead time; the emulator cannot deliver Lens notices.
- Uses Open-Meteo without a key; refreshes every 30 minutes by default while open.
- Synthetic emulator preview uses fictional data and does not validate Lens permissions, live forecast behavior or physical glasses rendering.

SHA-256 is recorded in `SHA256SUMS.txt`.
