# Driving HUD

Driving HUD is a Lens hosted RPK for io-local glasses. It shows live GPS speed in MPH, a speed limit, upcoming sharp bends and an optional perspective road preview. Turn the Crown or press to switch between **Speed First**, **Road Preview** and **Quiet Glance**. The road-preview bend marker sits on the left side of the displayed road for UK left-hand traffic; its arrow points in the direction of the bend.

![Speed First emulator preview](../../screenshots/apps/driving-hud-speed-first.png)

![Road Preview emulator preview](../../screenshots/apps/driving-hud-road-preview.png)

![Quiet Glance emulator preview](../../screenshots/apps/driving-hud-quiet-glance.png)

## Data and setup

Enable **Location** on the app page in Lens. The app reads the current GPS position, speed and course while it is open. Speed is calculated locally from the GPS speed. It does not save location.

Enable **Heading** for a calibrated glasses compass fallback when GPS course is missing. Looking sideways can affect this fallback. GPS course has priority. The display identifies the source. Lens build 392923 reports sensor switches, while the upstream table says Next build. Lens 1.0 (202612302023) and firmware 261231.0412 are separate identifiers.

### OpenFreeMap bridge

Run the included [bridge](../../tools/driving-hud-map/) on a computer reachable from the phone. In that directory run `npm ci` with Node 22.18+, set `HUD_TOKEN` to a random secret of at least 24 characters, then run `node server.mjs`. Forward HTTPS POST /road through your HTTPS reverse proxy to loopback port 8787. Enter the HTTPS origin and token in Lens, enable the address and leave site and operation empty.

The bridge receives coordinates and course at most once per six seconds. It fetches approximate area tiles from [OpenFreeMap](https://openfreemap.org/) using [OpenMapTiles](https://openmaptiles.org/) and [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). For posted limits set `HUD_OVERPASS` to a trusted private Overpass interpreter URL before starting the bridge. This sends precise coordinates to that endpoint. A matched OSM way supplies both geometry and explicit limits. Otherwise vector tiles provide geometry only. The preview stops at the matched feature boundary. It cannot predict a junction choice or guarantee a correct match on parallel roads. Unknown limits show --.

### Optional API Anything adapter

Use a read-only operation. Set the exact HTTPS service address, bearer token, site ID and operation name in Lens, then enable that address for this app. The app sends a small location snapshot request at most once every 30 seconds. It sends latitude, longitude, course and the requested 900 m ahead radius only to the address you configured. The Lens secret is sent only to that address.

The operation receives a POST body like:

```json
{
  "args": {
    "latitude": 51.5,
    "longitude": -0.12,
    "course": 12,
    "radiusM": 900,
    "speedUnit": "mph",
    "sideOfRoad": "left"
  }
}
```

Return a JSON object in `data` (or directly) with the road centreline ordered in the direction of travel:

```json
{
  "data": {
    "roadName": "Example Road",
    "speedLimitMph": 30,
    "road": [
      { "latitude": 51.5, "longitude": -0.12 },
      { "latitude": 51.501, "longitude": -0.1202 }
    ]
  }
}
```

The speed limit should be `null` when the source does not know it. Do not infer a limit from road type or country defaults. Provide up to 80 centreline points. Sharp bends are detected on-device from a direction change of at least 35 degrees; a 60 degree change is labelled **SHARP**. The adapter should match the location and course to the current road, respect directional speed-limit tags and cache its map lookups. OSM data needs suitable attribution in the adapter's user-facing setup and source notes.

Turn on **Synthetic preview** to review the three cards without GPS or a service. It uses fictional data and should be off for driving.

## Limits

The upstream io-local guide documents the location API but its build matrix still says **Next build**, while the reported Lens release notes announce sensor switches. The emulator cannot emulate GPS permission, live service calls, Lens network approval, or physical glasses. Check those on the exact installed Lens and firmware before relying on this HUD. Map coverage and speed limits can be missing or stale; the app displays `--` when it has no limit rather than guessing.

## Build

```powershell
node --check apps/driving-hud/main.js
node --test apps/driving-hud/driving-hud.test.mjs
node tools/pack-rpk.mjs apps/driving-hud "Latest RPK's Developed (Current Versions)/Driving HUD/driving-hud-0.1.0.rpk"
```
