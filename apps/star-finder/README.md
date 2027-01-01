# Star Finder

Star Finder is a local Lens hosted RPK for the RayNeo IO glasses. It draws a monochrome 540 × 220 sky map, a bright-star selection list with a moving direction arrow, object details and a compact tonight screen. It has no network destinations or external data dependency.

Current release: **0.1.2**. It uses Lens's documented drawing tones and options, keeps unsupported events out, exposes **Back to Sky** as a Crown-selectable item, and avoids directional guidance until location and calibrated heading are available.

## Controls

- Crown turn: switch between Live Sky, Find Object, Object Info and Tonight; on Find Object, browse the catalogue.
- Crown press: open the finder, select the highlighted target, or return to the sky.
- Select **Voice Search** at the end of the finder list and press the Crown to say an object name such as “Find Jupiter”. Speech starts only after that explicit press; nearby speech may be transcribed as text by Lens. It is used only to choose a catalogue target.
- On Find Object, Crown-turn to **Back to Sky** and press to return. Object Info and Tonight return to Live Sky with a press.

Set manual latitude and longitude in Lens setup. Automatic location requests one fix when enabled; if it is denied or unavailable, the app uses the manual coordinates and displays that state. Enable Heading and Head movement in the Lens app permissions for directional aiming. Heading must report calibrated degrees. The heading correction setting is a user-entered offset; the documented API does not expose magnetic declination, so this does not automatically convert magnetic north to true north.

## Astronomy and limits

Star coordinates are a small bundled bright-star subset. Altitude and azimuth use local sidereal time and standard spherical conversion. Planet and Moon positions use compact low-precision orbital approximations and are suitable for a directional overview, not telescope alignment or precise ephemerides. Object magnitude for planets is indicative; distance is not supplied. Tonight shows current above-horizon targets and approximate sunrise/sunset. Astronomical twilight and event calendars are not included.

Lens documents `iolocal.location`, `iolocal.heading`, `iolocal.motion` and `iolocal.listen`, but its hosted-app build matrix still labels sensor APIs as Next build while the user-reported release notes announce the permission switches. The app handles missing, denied and uncalibrated readings; real sensor availability, motion axis mapping, update cadence, compass accuracy, speech permission and physical-glasses rendering need testing on the exact Lens and firmware versions. Raw motion is integrated for relative head aiming and can drift. Use the heading correction setting to adjust compass bias. Live sky marks targets approximately and does not provide precise alignment. Voice search starts only after choosing Voice Search in the finder and pressing the Crown. It reads Lens speech text, so nearby speech may be transcribed; the text is used only to find a catalogue name.

The repository emulator does not emulate Lens location, heading or motion. Its output can review layout only. No synthetic sensor values are used on real hardware.

## Validation status

- [x] Local coordinate conversions, catalogue and approximate lunar/planetary positions.
- [x] Live sky, object finder with moving direction arrow, details, tonight and Crown navigation.
- [x] Manual/automatic location, heading offset, display settings and press-started voice search.
- [x] Synthetic calculation, navigation, arrow and voice tests; four emulator screen captures.
- [ ] Validate heading and raw motion signatures, orientation axes, drift, cadence, speech permission and rendering on the reported Lens build and glasses.
- [ ] Improve ephemeris precision and add twilight/event listings if a reliable lightweight local method is selected.

## Development

From the repository root:

```powershell
node --check apps/star-finder/main.js
node --test apps/star-finder/star-finder.test.mjs
node tools/pack-rpk.mjs apps/star-finder build/star-finder-check.rpk
```
