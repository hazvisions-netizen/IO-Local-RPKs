# Star Finder

Star Finder is a local Lens hosted RPK for the RayNeo IO glasses. It draws a monochrome 540 × 220 sky map, a bright-star selection list, object details and a compact tonight screen. It has no network destinations or external data dependency.

## Controls

- Crown turn: switch between Live Sky, Find Object, Object Info and Tonight; on Find Object, browse the catalogue.
- Crown press: open the finder, select the highlighted target, or return to the sky.
- Lens back action: return to Live Sky.

Set manual latitude and longitude in Lens setup. Automatic location requests one fix when enabled; if it is denied or unavailable, the app uses the manual coordinates and displays that state. Enable Heading and Head movement in the Lens app permissions for directional aiming. Heading must report calibrated degrees. The heading correction setting is a user-entered offset; the documented API does not expose magnetic declination, so this does not automatically convert magnetic north to true north.

## Astronomy and limits

Star coordinates are a small bundled bright-star subset. Altitude and azimuth use local sidereal time and standard spherical conversion. Planet and Moon positions use compact low-precision orbital approximations and are suitable for a directional overview, not telescope alignment or precise ephemerides. Object magnitude for planets is indicative; distance is not supplied. Tonight shows current above-horizon targets and approximate sunrise/sunset. Astronomical twilight and event calendars are not included.

Lens documents `iolocal.location`, `iolocal.heading` and `iolocal.motion`, but its hosted-app build matrix still labels sensor APIs as Next build while the user-reported release notes announce the permission switches. The app handles missing, denied and uncalibrated readings; real sensor availability, motion axis mapping, update cadence, compass accuracy and physical-glasses rendering need testing on the exact Lens and firmware versions. Raw motion is integrated for relative head aiming and can drift. Use the heading correction setting to adjust compass bias. Live sky marks targets approximately and does not provide precise alignment.

The repository emulator does not emulate Lens location, heading or motion. Its output can review layout only. No synthetic sensor values are used on real hardware.

## Development

From the repository root:

```powershell
node --check apps/star-finder/main.js
node --test apps/star-finder/star-finder.test.mjs
node tools/pack-rpk.mjs apps/star-finder build/star-finder-check.rpk
```
