# Driving HUD

Driving HUD is a Lens hosted RPK for io-local glasses. It shows live GPS speed in MPH, a speed limit, upcoming sharp bends and an optional perspective road preview. Turn the Crown or press to switch between **Speed First**, **Road Preview** and **Quiet Glance**. The road-preview bend marker sits on the left side of the displayed road for UK left-hand traffic; its arrow points in the direction of the bend.

## Data and setup

Enable **Location** on the app page in Lens. The app reads the current GPS position, speed and course while it is open. Speed is calculated locally from the GPS speed. It does not save location.

Live road limits and road geometry need a read-only API Anything operation because public OSM Overpass servers are not a suitable high-frequency production source for a driving app. Set the exact HTTPS service address, bearer token, site ID and operation name in Lens, then enable that address for this app. The app sends a small location snapshot request at most once every 30 seconds. It sends latitude, longitude, course and the requested 900 m ahead radius only to the address you configured. The Lens secret is sent only to that address.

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
