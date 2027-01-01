# System Monitor

System Monitor is a read-only Lens hosted RPK for RayNeo IO glasses. It reads selected Home Assistant entity states and rotates through PC Performance, Server Monitor and Network Monitor with Crown turns. Press to refresh. It does not connect to monitored computers, servers, routers or speed-test services directly.

## Home Assistant setup

1. In Lens, open System Monitor setup and enter the primary Home Assistant address. The optional secondary address can be a second HTTPS endpoint or a Tailscale address. Enter and enable each exact address in Lens; the iPhone must have Tailscale connected for remote routes.
2. Create a Home Assistant long-lived access token and enter it in the Lens secret field. Lens stores the token securely on the iPhone; the RPK contains no credentials.
3. Press **Test and load Home Assistant entities**. Lens fills the metric choices from the entities Home Assistant currently exposes. Select the entity for each metric. Choices are filtered by common labels and IDs to make setup easier, but entity IDs are never assumed. For custom names, select from Additional sensors.
4. Select extra entities for metrics such as CPU/GPU temperature and clocks, frametime, VRAM, power, Pi-hole, packet loss, service availability, throughput and connected-device count. On the glasses, up to two selected extras appear on each category where their entity name best matches; unmatched extras may appear on more than one card.
5. Set the refresh interval. The app polls only selected entities, and never runs speed tests. The speed test value is the historical result provided by the selected Home Assistant entity; live throughput uses separate selected entities.

Missing or unavailable entities remain visibly unavailable. Reads can fail over to the secondary address. The token and all traffic go only to the addresses the user entered and enabled in Lens. An entity refresh retrieves the entity inventory only in phone setup; normal glasses refreshes request selected entity states.

## Connecting a PC or server

The data path is:

```text
PC/server sensor provider  ->  Home Assistant entities  ->  System Monitor on Lens  ->  glasses
```

System Monitor connects only to Home Assistant. It does not install a client on the PC, scan the LAN, or connect directly to a game, GPU tool, server, router or container host. The device must first publish its readings into Home Assistant; then select those entities in the Lens setup form.

### Windows PC

A practical route is [HASS.Agent .NET10](https://hass-agent.com/), together with its [Home Assistant integration](https://hass-agent.com/integration/). Install the Windows client, add the matching integration in Home Assistant, and connect the client using one of the supported Home Assistant API or MQTT modes. Enable the sensors you want in the client and verify that their entities appear in Home Assistant before opening System Monitor setup. The integration creates Home Assistant entities from the sensors the client advertises; its supported sensor set and requirements depend on matching client/integration versions. See its [setup guide](https://hass-agent.com/getting-started/) and [entity list](https://hass-agent.com/integration/entities/).

Choose those entities for PC CPU, memory, active application and online readings in System Monitor. Temperature, clock speed, VRAM, FPS, frametime and power are available only if the PC sensor provider publishes them. HASS.Agent documents custom sensors, including values from LibreHardwareMonitor, but System Monitor does not create or calculate those readings. For FPS or frametime, configure a provider that can export the values as Home Assistant entities (for example through MQTT), then select those entities. The MQTT integration supports discovered or manually configured sensors; see the [Home Assistant MQTT sensor guide](https://www.home-assistant.io/integrations/sensor.mqtt/).

### Linux servers

Home Assistant's [Glances integration](https://www.home-assistant.io/integrations/glances/) reads a Glances instance running in Web Server Mode on the server. Add that integration to Home Assistant, confirm the resulting CPU, memory, disk, uptime, temperature or network entities in Home Assistant, then choose them in System Monitor. Available sensors depend on the host and Glances setup; GPU readings, for example, may need additional host-side support. For Docker containers or individual services, use entities provided by the relevant Home Assistant integration or publish your own status sensors, then select the ones to display.

### Network readings

Add the router, WAN, VPN, Pi-hole and throughput integrations you use to Home Assistant and select their entities. A speed-test entity should represent the integration's last completed test; System Monitor only reads that stored result and never starts a test. Choose separate live throughput sensors for current traffic. The app cannot produce a metric that Home Assistant does not expose.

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
