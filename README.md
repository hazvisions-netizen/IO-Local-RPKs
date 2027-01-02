# IO-Local RPKs

This repository documents and develops hosted RPK apps for **io-local**, the iOS Lens app and glasses firmware project by [Nelssec](https://github.com/nelssec/io-local).

An io-local hosted RPK is a JavaScript app package that Lens runs on the iPhone and draws on the glasses. It is separate from a native RayNeo RApp and from apps for RayNeo stock firmware.

## Start here

- [RPK app development guide](docs/rpk-app-development.md) explains the package format, Lens setup forms, permissions, network access, security, testing and installation.
- [Apps](Apps.md) lists the currently published apps with emulator screenshots.
- [Home Control app](apps/home-control/README.md) is the current real app case study for Home Assistant.
- [Home Control RPK 0.6.6](Latest%20RPK%27s%20Developed%20%28Current%20Versions%29/Home%20Control/home-control-0.6.6.rpk) is the credential-free package for Lens.

## Apps

These previews use synthetic emulator data; they do not show live service information or prove physical-glasses behaviour.

### Currency

**Version:** 0.1.0 - Voice-first travel conversion with locally calculated Frankfurter daily reference rates, offline cache, fees, bill splits and favourites.

**Aim:** Quickly convert foreign prices into a chosen home currency using Crown-started speech commands or Crown amount entry. Lens speech recognition is required for voice input; the upstream guide does not state whether transcription uses a network connection.

![Currency app icon](screenshots/apps/currency-icon.svg)

![Currency converter synthetic emulator preview](screenshots/apps/currency-home.png)

[Currency setup, speech and rate limitations](apps/currency/README.md) · [App catalogue](Apps.md) · [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Currency/currency-0.1.0.rpk)

### PriceChecker

**Version:** 0.1.0 - Voice-first grocery lookup, dated Open Prices comparisons, saved products and an optional authorised retail endpoint.

**Aim:** Check grocery product prices and compare supported offers from RayNeo IO glasses. Broad retail and second-hand coverage depends on an optional endpoint; no market-wide lowest-price claim is made.

![PriceChecker home emulator preview](screenshots/apps/pricechecker-home.png)

[PriceChecker setup and provider limitations](apps/pricechecker/README.md) · [App catalogue](Apps.md) · [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/PriceChecker/pricechecker-0.1.0.rpk)

### System Monitor

**Version:** 0.1.0 - First release with three Home Assistant telemetry pages, dynamic entity selection, read-only route failover and local history graphs.

**Aim:** View configurable PC performance, server health and network telemetry from selected Home Assistant entities on a compact glasses HUD.

![System Monitor PC dashboard emulator preview with synthetic data](screenshots/apps/system-monitor-pc.png)

[System Monitor setup and usage](apps/system-monitor/README.md) · [App catalogue](Apps.md) · [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/System%20Monitor/system-monitor-0.1.0.rpk)

### Home Control

**Version:** 0.6.6 - Fixes folder device state updates after toggles and makes the selected device clear with a left-side arrow.

**Aim:** View and control selected Home Assistant devices, a boiler thermostat, up to two air conditioners and alarm functions from the glasses. Organise supported controls into folders, see selected folder contents beside the folder list and the selected thermostat's current temperature in every header, and use explicitly started speech text to navigate.

![Home Control dashboard preview](screenshots/apps/home-control-dashboard.png)

![Home Control Folder Wheel emulator preview](screenshots/apps/home-control-folder-wheel.png)

![Home Control folder controls emulator preview](screenshots/apps/home-control-folder.png)

![Home Control heating screen preview](screenshots/apps/home-control-heating.png)

[Home Control setup and usage](apps/home-control/README.md) · [App catalogue](Apps.md)

### Flight Departures

**Version:** 0.8.2 - Keeps long status and terminal descriptors inside the destination column.

**Aim:** Choose or find an airport, filter its loaded departures by a spoken destination, and browse the board using Aviationstack, Airportia, or an optional user-run API Anything adapter.

![Flight Departures board preview](screenshots/apps/flight-departures-board.png)

[Flight Departures setup and usage](apps/flight-departures/README.md) · [App catalogue](Apps.md)

### RainWatch

**Version:** 1.0.0 - Initial local testing release; not published.

**Aim:** Glance at current conditions, estimated rain timing and intensity, 60-minute precipitation steps and hourly rain chances using Open-Meteo forecasts, with an optional Lens notice before forecast rain.

![RainWatch synthetic emulator preview](screenshots/apps/rainwatch-home.png)

[RainWatch setup, data source and limitations](apps/rainwatch/README.md) · [App catalogue](Apps.md)

### Trains

**Version:** 1.6.1 - Reuses the UK time formatter when mapping Transitous service rows.

**Aim:** Search UK arrivals or direct departures using live National Rail Darwin or no-token Transitous open timetable data; type or explicitly start a speech query, browse times and available platform information, and save favourite searches on the phone.

![Trains synthetic Crown menu preview](screenshots/apps/trains-route-board.png)

[Trains setup and usage](apps/trains/README.md) · [App catalogue](Apps.md)

### Flappy IO

**Version:** 1.8.0 - 10 FPS draw target with the game timer sleeping outside active play.

**Aim:** Fly through the gaps on the glasses display, score by passing pipes and beat the best score saved on the phone.

![Flappy IO title screen emulator preview](screenshots/apps/flappy-io-title.png)

[Flappy IO setup and controls](apps/flappy-wings/README.md) · [App catalogue](Apps.md)

### Alien Intercept

**Version:** 0.1.5 - Clear five aliens per wave for a bonus life; starts with four lives, slows escapes and increases head response.

**Aim:** Aim at geometric aliens by turning the head, hold the fixed reticle to lock and fire, and survive increasingly difficult waves. Requires Lens head movement permission; physical sensor support is unverified.

[Alien Intercept instructions](apps/alien-intercept/README.md) · [App catalogue](Apps.md)

### Driving HUD

**Version:** 0.1.5 - Extends the perspective road down to the display edge and puts the car marker in the UK left lane.

**Aim:** Show GPS speed in MPH, a mapped speed limit and upcoming sharp bends without navigation.

![Driving HUD Speed First emulator preview with synthetic data](screenshots/apps/driving-hud-speed-first.png)

[Driving HUD setup and usage](apps/driving-hud/README.md) · [App catalogue](Apps.md)

### Star Finder

**Version:** 0.1.5 - Adds gyro deadband and smoothing plus a 5-degree compass movement threshold to reduce jitter.

**Aim:** Browse a local sky map and find stars, planets and deep-sky objects using manual or optional device location, calibrated heading, optional head-motion aiming and press-started voice search. The glasses show the interpreted look bearing and turn direction. Neptune is listed as a dim directional target. Physical sensor behavior remains unverified.

![Star Finder forward calibration synthetic emulator preview](screenshots/apps/star-finder-calibrate.png)

![Star Finder live sky synthetic emulator preview](screenshots/apps/star-finder-sky.png)

![Star Finder find screen synthetic emulator preview](screenshots/apps/star-finder-find.png)

![Star Finder object information synthetic emulator preview](screenshots/apps/star-finder-info.png)

![Star Finder tonight screen synthetic emulator preview](screenshots/apps/star-finder-tonight.png)

[Star Finder setup and limitations](apps/star-finder/README.md) · [App catalogue](Apps.md) · [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Star%20Finder/star-finder-0.1.5.rpk)

### SkyRadar

**Version:** 0.1.5 - Corrects Sky View pitch and keeps Radar View rotating with head direction.

**Aim:** Spot nearby aircraft from a location-centred radar, experimental head-oriented Sky View and Crown-scrolling list. Use observed aircraft callsigns and telemetry, with route hints clearly marked unverified.

![SkyRadar Radar View synthetic emulator preview](screenshots/apps/skyradar-radar.png)

[SkyRadar setup, sources and limitations](apps/skyradar/README.md) · [App catalogue](Apps.md) · [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/SkyRadar/skyradar-0.1.5.rpk)

### Compass

**Version:** 1.0.0 - Initial live heading compass.

**Aim:** Show the direction faced at the top of a rotating eight-point compass with a fixed crosshair and numeric bearing, using the glasses heading sensor.

![Compass synthetic emulator preview](screenshots/apps/compass-main.png)

[Compass setup and limitations](apps/compass/README.md) · [App catalogue](Apps.md) · [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Compass/compass-1.0.0.rpk)

### MeasureKit

**Version:** 0.1.0 - Offline glasses orientation and geometry estimates with required calibration, local readings and explicit geometry assumptions.

**Aim:** Estimate angles, level, ground distance, height, width, slope, rectangular area and volume using gravity-referenced motion and user-entered references. Sensor and physical measurement behavior still needs Lens and glasses validation.

**Preview:** Synthetic emulator screenshot pending; no physical device validation has been performed.

[MeasureKit setup and limitations](apps/measurekit/README.md) · [App catalogue](Apps.md) · [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/MeasureKit/measurekit-0.1.0.rpk)

### GyroPaint

**Version:** 0.1.0 - Experimental offline head-controlled canvas with independent strokes, shapes, trace challenges and local vector saves. Sensor behavior needs Lens and physical-glasses validation.

**Aim:** Draw on a compact monochrome glasses canvas using head movement and Crown controls.

**Preview:** Emulator screenshot pending; sensor input remains unverified in the local emulator.

[GyroPaint instructions and limitations](apps/gyropaint/README.md) · [App catalogue](Apps.md) · [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/GyroPaint/gyropaint-0.1.0.rpk)

## Current Capabilities and Limitations

This is a changing snapshot. The upstream [hosted-app guide](https://github.com/nelssec/io-local/blob/main/examples/hosted/README.md) and Lens release notes currently disagree about the newest sensor APIs. The user reports running Lens build `392923`. The supplied changelog entry is Lens `1.0 (202612302023)` and says it brings io-local firmware `261231.0412`; keep these identifiers separate. Earlier build `202612301754` remains the upstream-documented first build for dynamic setup and Tailscale addresses, not the current installed build.

### First documented in Lens build 202612301754

- Run JavaScript inside Lens on the iPhone and draw a monochrome 540 × 220 glasses screen.
- Respond to Crown turns and presses, app lifecycle events, and settings changes.
- Use Lens-generated setup forms for text, secrets, numbers, switches, choices, device addresses, dynamic multi-select lists (`pick`), dynamic folders (`groups`) and buttons (`action`).
- Organise phone settings into cards with subtitles, and return app-populated options and short status through `iolocal.settings.offer()` and `iolocal.settings.status()`.
- Leave a Lens notice for when an app is closed, when `iolocal.notice` is declared and allowed.
- Keep app preferences in per-app storage and make network requests to destinations the user has enabled in Lens.
- Reach user-entered home LAN and Tailscale addresses through an `address` field, including private IPs and `.ts.net` names. Lens requires the exact destination to be enabled for that app.
- Use the documented hosted `iolocal` APIs and a limited subset of `rapp` exports.

### Newly announced opt-in capabilities

The changelog for the reported newer Lens release says apps can ask for location, heading, words and head movement. Each capability has its own app-page switch and starts off. The upstream guide's API reference documents the permission names `iolocal.location`, `iolocal.location.coarse`, `iolocal.heading`, `iolocal.listen` and `iolocal.motion`, but its build matrix still says **Next build**. Treat the release note as evidence that the permission controls have shipped, record this upstream documentation mismatch, and confirm the exact Lens/firmware combination before relying on behavior.

- Location can provide exact position, speed and course, or coarse position without speed/course.
- Heading provides the direction the wearer faces.
- Listening returns speech as text, not raw microphone audio. The current guide says `iolocal.listen.start()` must be called from a user `press` handler; tell users nearby speech may be transcribed.
- Motion can provide nod/glance events and head-motion samples. Stop raw motion when it is not needed and never use a nod for an irreversible action.
- The changelog also lists `URL`, `URLSearchParams`, `btoa` and `atob` as available.

The same changelog says these permissions had not been tried on real glasses before that release. No app or emulator check here proves sensor behavior on physical glasses. Declare only needed permissions, handle denied/unavailable cases, and test the exact installed build before release.

### Still restricted

- Run independently on the glasses; Lens on the iPhone must be connected.
- Access raw microphone audio, contacts, photos or arbitrary files through the hosted-app API.
- Use the full native RayNeo RApp API or draw a full-colour interface with unrestricted images.

Network access is off until the user allows an app's declared destination. Internet hosts must use HTTPS; home LAN and Tailscale addresses are entered by the user in an `address` field and follow separate Lens checks. Home Control 0.6.6 offers Home Assistant entities during phone setup, keeps runtime polling to selected items, and requests only speech-text permission for explicit voice navigation. Voice selects a screen and never executes a device action. Dynamic setup, address permissions, Tailscale behavior and speech permissions still need a real Lens check; the emulator is only a preview and does not prove Lens permissions or physical-glasses behavior.

### Use your own home server as a data adapter

When a direct API is costly, limited or unavailable, an app can optionally read from a small adapter running on the user's own home server. Tools such as [API Anything](https://github.com/goodnight000/api-anything) can fetch an allowed source and return only the fields the app needs. Configure the app with a user-entered Lens `address` and keep the adapter's bearer token in a Lens `secret`; use HTTPS and a narrowly scoped read-only operation. Respect the source's terms and access rules. This can reduce dependence on paid API plans, but it does not guarantee free, stable or permitted access. Keep direct API support as an option when it is useful, and document the server setup for users who choose the adapter.

## Build and check Home Control

These commands are for developers changing Home Control. Run them from this repository folder with Node.js 22.18 or newer. The first checks JavaScript syntax, the second runs offline tests with fake Home Assistant data, and the third packages the current source into a local RPK for inspection or installation. It does not replace the published RPK in the latest releases folder.

```powershell
node --check apps/home-control/main.js
node --test apps/home-control/home-control.test.mjs
node tools/pack-rpk.mjs apps/home-control build/home-control-check.rpk
```

The tests do not connect to your Home Assistant or verify Lens and glasses behavior. The package contains secret field declarations, not credentials; enter your real details through the Lens setup form on your iPhone.

## RPK emulator

Run `node tools/rpk-emulator/server.mjs` and open `http://127.0.0.1:4173` to load a compatible RPK. It shows a glasses screen and an approximate Lens iPhone setup form. See the [RPK emulator guide](tools/rpk-emulator/README.md) for controls, security behavior, and limitations.

![IO-Local RPK emulator overview](screenshots/emulator-overview.png)

## Repository layout

```text
apps/       Current hosted app source, instructions/tests, and each app's previous-versions archive
docs/       General guides and dated lessons learned
Latest RPK's Developed (Current Versions)/<App>/  Only the latest reviewed RPK, checksum, and release notes
screenshots/  Emulator overview and current app preview screenshots
tools/      Packaging helpers and the standalone RPK emulator
```

When app behavior or Lens capabilities are learned, update the general guide and the relevant app notes in the same change. See [AGENTS.md](AGENTS.md) for repository maintenance rules.
