# SkyRadar

SkyRadar is a Lens hosted RPK for io-local glasses with three cards: **Radar View**, **Sky View**, and **Nearby Aircraft**. Crown turn moves from Radar to Sky to Nearby; on Nearby it scrolls the list, ending at **Back to Radar**. Crown press opens selected aircraft details. The details card has an info page and an approximate **Find Aircraft** guidance page; press returns to Nearby. Sky View press recentres its relative head-motion estimate. Radar View defaults to pointing-up and uses compass heading plus relative head yaw. The radar supports north-up or heading-up orientation and 2, 5, 10, 25, or 50 nautical mile ranges.

![SkyRadar Radar View emulator preview](../../screenshots/apps/skyradar-radar.png)

![SkyRadar Sky View emulator preview](../../screenshots/apps/skyradar-sky.png)

![SkyRadar Nearby Aircraft emulator preview](../../screenshots/apps/skyradar-nearby.png)

![SkyRadar selected aircraft details emulator preview](../../screenshots/apps/skyradar-details.png)

## Aircraft data and setup

Synthetic preview is available in Lens settings and uses fictional aircraft; it is off by default. Choose ADS-B.lol for the public feed, ADS-B.fi for personal non-commercial use, or **My tar1090 receiver** for a receiver you operate. ADS-B.lol currently documents 500 keyless requests per day per IP; its optional Lens secret key is sent in the `x-api-key` header. The app refreshes no faster than every three minutes (480 position requests per day at that setting), pauses requests while inactive and shows a visible error on HTTP 429. ADS-B.fi publishes a one-request-per-second limit and personal, non-commercial terms; SkyRadar polls it on the same slower schedule and credits the source below. Set a manual latitude and longitude if Lens location is denied or unavailable. The selected radius is sent to the provider in nautical miles.

For receiver mode, enter your own HTTPS receiver address in Lens settings and enable that exact address in Lens. SkyRadar requests only `/tar1090/data/aircraft.json`. Do not put private addresses or credentials in the package. The phone's Lens build must support user-entered address permissions for the address you configure.

SkyRadar shows callsigns from the position feed and does not infer airline names. Optional route hints use a single batched ADS-B.lol routeset request only after an aircraft is selected. This is a callsign match, not a live flight plan: the endpoint can return multi-leg or historical hints. The app labels it unverified, does not cache it across sessions or export it, and never presents it as a confirmed itinerary. ADSBDB route data is not used because its route-data reuse terms are restrictive. Altitude, speed and track are omitted when the feed has no value. Vertical speed is an estimate from two observations and is labelled as such. Position records older than 120 seconds are filtered. Elevation angle is approximate; it uses barometric/geometry altitude relative to the user's GPS altitude when available.

Location and aircraft positions are sent to the selected public position provider. If route hints are enabled, SkyRadar also sends only the selected aircraft's callsign and current position to ADS-B.lol. A user-run receiver mode sends the manual or current location only to that receiver. The app does not save location history. ADS-B.lol position data is published under ODbL 1.0; attribution is included below. ADS-B.fi data is personal-use-only and must not be used for commercial redistribution.

## Sky View limits

Sky View places aircraft by calculated bearing and approximate elevation against compass heading and integrated head movement. It is an experimental directional aid, not a precise aircraft identification or safety instrument. Head-motion integration can drift; the Lens hosted-app sensor build table and release notes have differed, so motion and compass behavior need validation on the installed Lens and glasses. Location, heading and motion each require their own Lens permission switch. Location is used to request nearby aircraft; heading and motion are used only for the directional display. Manual compass correction is available because Lens does not expose magnetic declination.

The emulator preview uses only fictional records. It does not validate Lens permissions, sensor accuracy, network access on the device or physical-glasses rendering. Check the installed Lens release and glasses before relying on location, compass, head movement or user-entered receiver addressing.

## Data sources and attribution

- Live aircraft positions: [ADS-B.lol open data](https://www.adsb.lol/docs/open-data/api), licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Its current keyless quota and API key instructions are documented at [free ADS-B API](https://www.adsb.lol/docs/open-data/free-adsb-api).
- Optional personal non-commercial positions: [ADS-B.fi open data](https://github.com/adsbfi/opendata). Its terms require attribution and limit public-endpoint use to one request per second.
- Optional local position feed: user-operated readsb/tar1090 `aircraft.json` endpoint.
- Optional callsign route hints: ADS-B.lol `/api/0/routeset`, queried only for the selected aircraft and displayed as unverified.

## Build

```powershell
node --check apps/skyradar/main.js
node --test apps/skyradar/skyradar.test.mjs
node tools/pack-rpk.mjs apps/skyradar "Latest RPK's Developed (Current Versions)/SkyRadar/skyradar-0.1.5.rpk"
```
