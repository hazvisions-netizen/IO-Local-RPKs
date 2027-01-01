# System Monitor

System Monitor is a read-only Lens hosted RPK for RayNeo IO glasses. It reads selected Home Assistant entity states and rotates through PC Performance, Server Monitor and Network Monitor with Crown turns. Press to refresh. It does not connect to monitored computers, servers, routers or speed-test services directly.

## Home Assistant setup

1. In Lens, open System Monitor setup and enter the primary Home Assistant address. The optional secondary address can be a second HTTPS endpoint or a Tailscale address. Enter and enable each exact address in Lens; the iPhone must have Tailscale connected for remote routes.
2. Create a Home Assistant long-lived access token and enter it in the Lens secret field. Lens stores the token securely on the iPhone; the RPK contains no credentials.
3. Press **Test and load Home Assistant entities**. Lens fills the metric choices from the entities Home Assistant currently exposes. Select the entity for each metric. Choices are filtered by common labels and IDs to make setup easier, but entity IDs are never assumed. For custom names, select from Additional sensors.
4. Select extra entities for metrics such as CPU/GPU temperature and clocks, frametime, VRAM, power, Pi-hole, packet loss, service availability, throughput and connected-device count. On the glasses, up to two selected extras appear on each category where their entity name best matches; unmatched extras may appear on more than one card.
5. Set the refresh interval. The app polls only selected entities, and never runs speed tests. The speed test value is the historical result provided by the selected Home Assistant entity; live throughput uses separate selected entities.

Missing or unavailable entities remain visibly unavailable. Reads can fail over to the secondary address. The token and all traffic go only to the addresses the user entered and enabled in Lens. An entity refresh retrieves the entity inventory only in phone setup; normal glasses refreshes request selected entity states.

## Display and limits

The green monochrome 540 × 220 HUD has three Crown-switchable pages, compact values, progress bars for percentage-like readings and a short history graph built from recent readings on this iPhone. Units are taken from Home Assistant. The UI cannot infer a unit when an entity does not supply one. Home Assistant integrations must provide the requested telemetry; System Monitor does not install integrations or create sensors.

Lens currently limits a setup form to 24 fields; this app uses that allowance for 18 primary metric selectors plus connection and extra-sensor setup. More specialized readings can be selected in Additional sensors. Multiple server values can be selected as extras, but the first release does not provide separate named server pages or per-server grouping. Docker, service and alert detail depends on the entities exposed by the user's integrations.

## Validation

From the repository root:

```powershell
node --check apps/system-monitor/main.js
node --test apps/system-monitor/system-monitor.test.mjs
node tools/pack-rpk.mjs apps/system-monitor "Latest RPK's Developed (Current Versions)/System Monitor/system-monitor-0.1.0.rpk"
```

Synthetic tests do not verify Home Assistant connectivity, Lens app-populated settings, Tailscale routing or physical glasses rendering. Emulator previews use fake entities only.
