# Driving HUD

Driving HUD is a Lens hosted RPK for io-local glasses. It shows GPS speed in MPH, the mapped speed limit, upcoming sharp bends and a perspective road preview. Turn the Crown or press to switch between **Speed First**, **Road Preview** and **Quiet Glance**. The road-preview car marker sits in the left lane for UK traffic, and the projected road extends to the lower edge of the display. Use the Lens phone form to choose **Small**, **Medium** or **Large** speed and speed-limit text. These presets are substantially smaller than the previous release; Small is the default. The current compass direction and heading source appear along the top.

![Speed First emulator preview](../../screenshots/apps/driving-hud-speed-first.png)

![Road Preview emulator preview](../../screenshots/apps/driving-hud-road-preview.png)

![Quiet Glance emulator preview](../../screenshots/apps/driving-hud-quiet-glance.png)

## Live data

There is no API key, custom server or bridge to configure. Speed is calculated on the glasses from GPS. For road geometry and explicitly mapped speed limits, the app sends the current GPS position and course directly to the public [Britain and Ireland Overpass endpoint](https://overpass.atownsend.org.uk/api/interpreter), which serves OpenStreetMap data. The app refreshes road data no more than once every 20 seconds while open. This endpoint covers Britain and Ireland and may be slow or unavailable; the HUD keeps showing GPS speed and displays `--` when it cannot get a mapped limit. It never guesses a speed limit from the road type.

Road matching allows a wider position offset based on the reported GPS accuracy and prefers the previously matched road when it remains nearby. A brief failed or ambiguous match keeps the last result for up to 90 seconds while the GPS position remains near that road. Without a usable GPS course or calibrated heading, the HUD can still match a road and show its non-directional speed limit; the perspective preview waits for heading because it cannot know which way to project the road. Directional speed-limit tags are withheld until direction is known.

[OpenFreeMap](https://openfreemap.org/) also provides free map tiles with no API key. Those tiles are designed for rendering a conventional map; they do not offer the road-and-speed-limit lookup this HUD needs. The HUD draws its simplified perspective road from OpenStreetMap road geometry instead. OpenStreetMap road tags can be missing or outdated, and road matching near parallel roads or junctions can be ambiguous.

The lookup sends the precise position and course to the public endpoint. It does not send GPS speed or save the position. Enable **Location** in Lens. **Heading** is used only as a calibrated fallback when GPS course is unavailable; GPS course takes priority. Lens build 392923 reports sensor switches, while the upstream table still says Next build. Lens 1.0 (202612302023) and firmware 261231.0412 are separate identifiers.

OpenStreetMap data is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The upstream Lens documentation and release notes disagree about when location and heading APIs became available, so verify them on the installed Lens and glasses. The emulator only uses fictional preview values and does not test live network access, Lens permissions or physical glasses.

## Preview

Turn on **Synthetic preview** in the Lens setup form to review the three cards without GPS or network access. Turn it off for live data.

## Build

```powershell
node --check apps/driving-hud/main.js
node --test apps/driving-hud/driving-hud.test.mjs
node tools/pack-rpk.mjs apps/driving-hud "Latest RPK's Developed (Current Versions)/Driving HUD/driving-hud-0.1.5.rpk"
```
