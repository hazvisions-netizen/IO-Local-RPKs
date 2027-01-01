# SkyRadar

SkyRadar is a Lens hosted RPK for io-local glasses with three Crown-switchable cards: **Radar View**, **Sky View**, and **Nearby Aircraft**. Crown turn moves between cards; while Nearby Aircraft is open, it scrolls the list. Crown press advances the selected aircraft. The radar supports north-up or heading-up orientation and 2, 5, 10, 25, or 50 nautical mile ranges.

![SkyRadar radar card emulator preview](../../screenshots/apps/skyradar-radar.png)

## Aircraft data and setup

Synthetic preview is on by default and uses fictional aircraft. Turn it off in the Lens setup page for live data. Choose ADS-B.lol for the no-key public feed or **My tar1090 receiver** for a receiver you operate. ADS-B.lol's open feed is subject to its current quotas and may return HTTP 429; SkyRadar refreshes at most every three minutes and shows a visible error when data is unavailable. Set a manual latitude and longitude if Lens location is denied or unavailable. The selected radius is sent to the provider in nautical miles.

For receiver mode, enter your own HTTPS receiver address in Lens settings and enable that exact address in Lens. SkyRadar requests only `/tar1090/data/aircraft.json`. Do not put private addresses or credentials in the package. The phone's Lens build must support user-entered address permissions for the address you configure.

SkyRadar shows the callsign supplied by the position feed and labels route as unknown. A callsign-to-route database can describe a historic or scheduled route, not necessarily the aircraft's current itinerary, and its redistribution terms need separate review. It is not used here. Altitude, speed and track are omitted when the feed has no value. Elevation angle is approximate; it uses barometric/geometry altitude relative to the user's GPS altitude when available.

## Sky View limits

Sky View places aircraft by calculated bearing and approximate elevation against compass heading and integrated head movement. It is an experimental directional aid, not a precise aircraft identification or safety instrument. Head-motion integration can drift; the Lens hosted-app sensor build table and release notes have differed, so motion and compass behavior need validation on the installed Lens and glasses. Location, heading and motion each require their own Lens permission switch. Location is used to request nearby aircraft; heading and motion are used only for the directional display. Manual compass correction is available because Lens does not expose magnetic declination.

The emulator preview uses only fictional records. It does not validate Lens permissions, sensor accuracy, network access on the device or physical-glasses rendering.

## Build

```powershell
node --check apps/skyradar/main.js
node --test apps/skyradar/skyradar.test.mjs
node tools/pack-rpk.mjs apps/skyradar "Latest RPK's Developed (Current Versions)/SkyRadar/skyradar-0.1.0.rpk"
```
