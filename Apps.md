# Apps

Current releases of hosted RPK apps for io-local and Lens. Screenshots are emulator previews using synthetic data; they do not prove live service access or physical-glasses behaviour.

## Currency

**Version:** 0.1.0

**Aim:** Convert travel and shopping prices into a fixed home currency with Crown-started speech transcription, deterministic local command parsing, daily Frankfurter reference rates, offline caching, a quick reference table, estimated fees and bill splitting. Voice transcription's network dependency is not specified by the Lens guide.

![Currency app icon](screenshots/apps/currency-icon.svg)

![Currency converter synthetic emulator preview](screenshots/apps/currency-home.png)

- [Setup, speech, provider and limitations](apps/currency/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Currency/currency-0.1.0.rpk)

## PriceChecker

**Version:** 0.1.0

**Aim:** Search grocery products and dated community price observations by voice, compare supported offers, check an in-store price, and keep saved products on the phone. General retail and second-hand results require an optional authorised endpoint.

![PriceChecker home emulator preview](screenshots/apps/pricechecker-home.png)

- [Setup, provider schema and limitations](apps/pricechecker/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/PriceChecker/pricechecker-0.1.0.rpk)

## Home Control

**Version:** 0.6.6

**Aim:** View and control selected Home Assistant devices, a boiler thermostat, up to two air conditioners and an alarm. Organise supported controls into folders, use the split Clean Folder View by default to see selected folder contents beside the folder list, and navigate by voice after an explicit press.

![Home Control dashboard emulator preview](screenshots/apps/home-control-dashboard.png)

![Home Control Folder Wheel emulator preview](screenshots/apps/home-control-folder-wheel.png)

![Home Control folder controls emulator preview](screenshots/apps/home-control-folder.png)

- [Setup and usage](apps/home-control/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Home%20Control/home-control-0.6.6.rpk)

## System Monitor

**Version:** 0.1.2

**Aim:** View configurable PC, server and network telemetry from Home Assistant on a 540 × 220 glasses HUD. It reads only selected entities and keeps historical speed-test results distinct from live throughput.

![System Monitor PC dashboard emulator preview](screenshots/apps/system-monitor-pc.png)

- [Setup and usage](apps/system-monitor/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/System%20Monitor/system-monitor-0.1.0.rpk)

## Flight Departures

**Version:** 0.8.2

**Aim:** Choose or find an airport, filter loaded departures by a spoken destination, and browse the board using Aviationstack, Airportia's near-now board, or an optional user-run API Anything adapter.

![Flight Departures board emulator preview](screenshots/apps/flight-departures-board.png)

- [Setup and usage](apps/flight-departures/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Flight%20Departures/flight-departures-0.8.2.rpk)

## RainWatch

**Version:** 1.0.0 (local testing; not published)

**Aim:** Glance at current conditions, estimated rain timing and intensity, 60-minute precipitation steps and hourly rain chances using Open-Meteo forecasts. Lens location, press-started voice search and one scheduled rain notice are optional; no API key is required.

![RainWatch home screen emulator preview](screenshots/apps/rainwatch-home.png)

![RainWatch 60-minute graph emulator preview](screenshots/apps/rainwatch-graph.png)

![RainWatch hourly forecast emulator preview](screenshots/apps/rainwatch-hourly.png)

- [Setup, data source and limitations](apps/rainwatch/README.md)
- [Local testing RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/RainWatch/rainwatch-1.0.0.rpk)

## Trains

**Version:** 1.6.1

**Aim:** Search UK arrivals and destination-filtered departures using National Rail Darwin or Transitous open timetable data; type or explicitly start speech search, browse train times and available platforms, and save favourite searches.

![Trains synthetic Crown menu emulator preview](screenshots/apps/trains-route-board.png)

- [Setup and usage](apps/trains/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Trains/trains-1.6.1.rpk)

## Flappy IO

**Version:** 1.8.0

**Aim:** Fly through gaps, score by passing pipes and beat the best score saved on the phone.

![Flappy IO title screen emulator preview](screenshots/apps/flappy-io-title.png)

- [Setup and controls](apps/flappy-wings/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Flappy%20IO/flappy-io-1.7.0.rpk)

## Driving HUD

## Alien Intercept

**Version:** 0.1.6

**Aim:** Experimental stationary arcade shooter controlled by head motion. Aim with yaw and pitch, hold the reticle over an alien to fire, and survive waves. Requires `iolocal.motion`; the upstream build table and reported release notes disagree about availability, and physical behavior is unverified.

- [Instructions and limitations](apps/alien-intercept/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Alien%20Intercept/alien-intercept-0.1.5.rpk)

**Version:** 0.1.5

**Aim:** Show GPS speed in MPH, mapped speed limits and upcoming sharp bends across three switchable glasses cards. Fetches OpenStreetMap road data directly with no user API key or bridge setup, offers phone-side size controls and displays compass direction; the perspective road preview places its bend cue to the left for UK traffic.

![Driving HUD Speed First emulator preview with synthetic data](screenshots/apps/driving-hud-speed-first.png)

![Driving HUD Road Preview emulator preview with synthetic data](screenshots/apps/driving-hud-road-preview.png)

![Driving HUD Quiet Glance emulator preview with synthetic data](screenshots/apps/driving-hud-quiet-glance.png)

- [Setup and usage](apps/driving-hud/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Driving%20HUD/driving-hud-0.1.5.rpk)

## Star Finder

**Version:** 0.1.5

**Aim:** Browse a local sky map and find stars, planets and deep-sky objects using manual or optional device location, calibrated heading, optional head-motion aiming and press-started voice search. The glasses show the interpreted look bearing and turn direction. Neptune is listed as a dim directional target. Lens sensor behavior and physical-glasses rendering remain unverified.

![Star Finder forward calibration synthetic emulator preview](screenshots/apps/star-finder-calibrate.png)

![Star Finder live sky synthetic emulator preview](screenshots/apps/star-finder-sky.png)

![Star Finder find screen synthetic emulator preview](screenshots/apps/star-finder-find.png)

![Star Finder object information synthetic emulator preview](screenshots/apps/star-finder-info.png)

![Star Finder tonight screen synthetic emulator preview](screenshots/apps/star-finder-tonight.png)

- [Setup and limitations](apps/star-finder/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Star%20Finder/star-finder-0.1.6.rpk)

## SkyRadar

**Version:** 0.1.5

**Aim:** Spot nearby aircraft across Radar View, experimental head-tracked Sky View and a Crown-scrolling Nearby Aircraft list. Inspect observed ADS-B data, open aircraft details and use approximate directional guidance. Supports ADS-B.lol, ADS-B.fi personal use or a user-configured tar1090 receiver; route hints are optional and unverified.

![SkyRadar Radar View synthetic emulator preview](screenshots/apps/skyradar-radar.png)

- [Setup, data sources and limitations](apps/skyradar/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/SkyRadar/skyradar-0.1.5.rpk)

## Compass

**Version:** 1.0.0

**Aim:** Show the direction you face at the top of a rotating eight-point compass, with a fixed crosshair and numeric bearing, using the glasses heading sensor.

![Compass synthetic emulator preview](screenshots/apps/compass-main.png)

- [Setup and limitations](apps/compass/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/Compass/compass-1.0.0.rpk)

## MeasureKit

**Version:** 0.1.0 (first release; physical validation pending)

**Aim:** Make offline recreational estimates of glasses orientation, angles, level-ground distance, vertical height, width from calibrated heading, external slope from known rise/run, and entered rectangular area or volume. Mandatory calibration checks motion stability and direction; no camera, LiDAR, network or account is used.

**Preview:** Synthetic emulator screenshot pending. The local emulator does not validate Lens permissions, real sensor behavior, measurement accuracy or glasses rendering.

- [Setup, tools and limitations](apps/measurekit/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/MeasureKit/measurekit-0.1.0.rpk)

## GyroPaint

**Version:** 0.1.0 (local experimental preview; not published)

**Aim:** Draw on a compact monochrome glasses canvas using heading-relative horizontal movement and calibrated gyro-relative vertical movement. Includes independent strokes, shapes, trace challenges, tools and local vector saves. The emulator does not emulate sensors; physical behavior and sensor accuracy remain unverified.

**Preview:** Emulator screenshot pending; sensor input remains unverified in the local emulator.

- [Instructions and limitations](apps/gyropaint/README.md)
- [Latest RPK](Latest%20RPK's%20Developed%20(Current%20Versions)/GyroPaint/gyropaint-0.1.0.rpk)
