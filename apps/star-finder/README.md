# Star Finder

Star Finder is a local Lens hosted RPK for the RayNeo IO glasses. It draws a monochrome 540 × 220 sky map, a bright-star selection list with a moving direction arrow, object details and a compact tonight screen. It has no network destinations or external data dependency.

Current release: **0.1.6**. On launch, Star Finder asks you to look straight ahead, keep your head level and press the Crown to set the forward reference. Raw motion starts only after that step. The Live Sky footer shows the interpreted heading (for example, `LOOK 259 W`) and briefly shows `TURN < LEFT` or `TURN > RIGHT` while you turn.

## Controls

- Crown turn: switch between Live Sky, Find Object, Object Info and Tonight; on Find Object, browse the catalogue.
- Crown press: open the finder, select the highlighted target, or return to the sky.
- On launch, look straight ahead and press the Crown once to set the gyro reference.
- Select **Voice Search** at the end of the finder list and press the Crown to say an object name such as “Find Jupiter”. Speech starts only after that explicit press; nearby speech may be transcribed as text by Lens. It is used only to choose a catalogue target.
- On Find Object, Crown-turn to **Back to Sky** and press to return. Object Info and Tonight return to Live Sky with a press.

Set manual latitude and longitude in Lens setup. Automatic location requests one fix when enabled; if it is denied or unavailable, the app uses the manual coordinates and displays that state. Enable Heading and Head movement in the Lens app permissions for directional aiming. Heading must report calibrated degrees. Compass updates under 5° are ignored until movement accumulates to at least 5° from the last accepted heading. Gyro rates under 2°/s are ignored and larger rates are smoothed to reduce stationary jitter. **Horizon correction** defaults to +40° for the reported glasses alignment and shifts the plotted sky down; adjust it against the real horizon or a trusted star tracker. **Invert head motion axes** defaults off; turn it on if looking right/up moves the aim left/down. The verified Alien Intercept check needed both axes inverted, but Star Finder now starts with raw axes per the user's current setup preference. The **Compass direction** setting can switch between Normal and Reversed 180° if the live `LOOK` readout consistently points opposite your actual direction. Use **Heading correction** for a smaller offset; the API does not provide a magnetic declination value for automatic conversion to true north.

## Astronomy and limits

Star coordinates are a small bundled bright-star subset. Altitude and azimuth use local sidereal time and standard spherical conversion. Planet and Moon positions use compact low-precision orbital approximations and are suitable for a directional overview, not telescope alignment or precise ephemerides. Object magnitude for planets is indicative; distance is not supplied. Tonight shows current above-horizon targets and approximate sunrise/sunset. Astronomical twilight and event calendars are not included.

Lens documents `iolocal.location`, `iolocal.heading`, `iolocal.motion` and `iolocal.listen`, but its hosted-app build matrix still labels sensor APIs as Next build while the user-reported release notes announce the permission switches. The app handles missing, denied and uncalibrated readings; real sensor availability, update cadence, compass accuracy, speech permission and physical-glasses rendering need testing on the exact Lens and firmware versions. Motion samples provide gyro rates in degrees per second; Star Finder applies the chosen raw or inverted axis mapping after forward calibration and uses accepted compass updates as the absolute yaw reference. The +40° horizon correction comes from the user's comparison with a phone star tracker and still needs physical confirmation. Directional guidance remains approximate and is not suitable for telescope alignment. Voice search starts only after choosing Voice Search in the finder and pressing the Crown. It reads Lens speech text, so nearby speech may be transcribed; the text is used only to find a catalogue name.

Neptune is included as a directional target with a low-precision position, but it is too dim to see with the naked eye. The Tonight screen leaves it out of **Visible now**.

The repository emulator does not emulate Lens location, heading or motion. Its output can review layout only. No synthetic sensor values are used on real hardware.

## Validation status

- [x] Local coordinate conversions, catalogue and approximate lunar/planetary positions.
- [x] Forward calibration, live heading/turn indicator, object finder with moving direction arrow, details, tonight and Crown navigation.
- [x] Manual/automatic location, heading offset, display settings and press-started voice search.
- [x] Synthetic calculation, navigation, arrow, calibration and voice tests; five emulator screen captures.
- [ ] Validate heading and raw motion signatures, orientation axes, drift, cadence, speech permission and rendering on the reported Lens build and glasses.
- [ ] Improve ephemeris precision and add twilight/event listings if a reliable lightweight local method is selected.

## Development

From the repository root:

```powershell
node --check apps/star-finder/main.js
node --test apps/star-finder/star-finder.test.mjs
node tools/pack-rpk.mjs apps/star-finder build/star-finder-check.rpk
```
