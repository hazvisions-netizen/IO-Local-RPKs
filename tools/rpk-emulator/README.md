# IO-Local RPK Emulator

Use this local browser tool to inspect a hosted RPK before installing it in Lens. It provides a glasses display preview and an approximate iPhone setup form generated from the RPK manifest.

## Run it

From the repository root, start the server:

```powershell
node tools/rpk-emulator/server.mjs
```

Open `http://127.0.0.1:4173` in a browser on the same computer. To use a different port, pass it after the script name:

```powershell
node tools/rpk-emulator/server.mjs 4174
```

Then open `http://127.0.0.1:4174`.

## Load and use an RPK

1. Click **Load Currency example** or another included app example, or choose a compatible `.rpk` file with **Choose a local RPK file** and click **Load selected RPK**.
2. Review the app name, package ID, version and manifest-generated setup fields.
3. Change the preview settings if useful. Secret fields are fake, read-only values by default.
4. Click **Run with these preview settings**.
5. Use the Crown buttons or the keyboard arrows to move; use **Press**, Enter or Space to select. Click **Run / Restart** or **Stop app** as needed.
6. Use the **Synthetic gyro** joystick to send pitch and yaw; adjust roll with its slider. Dragging or using the joystick arrow keys sends `motion` events to a running app that declares `iolocal.motion`. The Centre button resets all three axes.
7. Click **Save PNG** to export the current glasses screen, or **Save current screen to app gallery** to replace that app's screenshot under `screenshots/apps/`.

The emulator accepts ZIP-based RPKs with root-level `manifest.json` and `main.js`. Imported packages are inspected in memory; the emulator does not save the uploaded RPK.

## Security and limits

Run the worker-template syntax regression check from the repository root with `node --test tools/rpk-emulator/emulator.test.mjs`.

- The server binds to `127.0.0.1` only.
- Gallery screenshot saving accepts PNG data only and writes to a fixed filename for one of the repository's known app IDs. It never accepts a caller-supplied filesystem path.
- App scripts run in a browser worker. Requests are blocked by default. Home Control receives synthetic Home Assistant states for switches, a main thermostat, two air conditioners and an alarm. Its default preview uses the split Clean Folder View; the air-con setup picker shows only the two synthetic AC fixtures. Flight Departures receives clearly labelled synthetic airport and departure records; unsupported requests fail.
- System Monitor receives synthetic PC, server and network entities. These fixtures include separate historical speed-test and live throughput values. They never contact Home Assistant or run a speed test.
- Flight Departures has an explicit **Enable live Aviationstack requests for this session** switch. When enabled, enter a real Aviationstack key to send HTTPS GET requests only to `api.aviationstack.com/v1/airports` and `/v1/timetable`. The local server relays these requests without writing or logging the key, rejects other hosts, paths, methods, and redirects, and the page clears the key when reloaded or closed. The key is still sent to Aviationstack in the documented `access_key` query parameter.
- API Anything mode always uses a synthetic fixture in the emulator. It never contacts the configured home-server address or sends its bearer token, even if Aviationstack live mode was enabled earlier in the session.
- Trains receives synthetic National Rail Darwin arrivals or destination-filtered departures. Its fake token remains local; the emulator never contacts National Rail.
- Currency receives a small synthetic EUR-base Frankfurter v2 rates response and a fictional currency metadata list. It never contacts Frankfurter. The emulator does not provide speech transcripts or a location fix for Currency; its mic display and location flow are not Lens permission validation.
- Keep live mode off to use the synthetic fixture without making external requests. Do not use this opt-in for other RPKs.
- The iPhone setup form is an approximation of Lens's manifest-generated form. For Home Control, it shows synthetic selectable entities and example folder assignments. For Flight Departures, it shows the static synthetic quick-airport fixture; for Trains, it shows synthetic station fixtures. It does not call either RPK's `offer` handler. Fixtures are selected by app package and setting key, and are not app-populated Lens lists.
- This emulator does not run Lens `offer`/`action` callbacks or reproduce live app-populated `pick`/`groups`, address permission switches or Tailscale routing. The Home Control connection test and live entity-list loading must be checked in Lens build `202612301754`. The gyro control provides synthetic motion events only for an app declaring `iolocal.motion`; it does not emulate Lens permission grants, notices or physical sensor behavior. The emulator does not provide location, heading or listen APIs. Do not use an emulator preview to claim Lens sensor support works.
- The synthetic Flight Departures records are only for reviewing the glasses layout and scrolling. They are fictional examples, not live flights.
- The synthetic Trains records are only for reviewing the board layout and scrolling. They are fictional examples, not live rail information.
- Driving HUD starts in its explicitly synthetic preview mode, with fictional GPS speed, speed limit and road geometry. The preview never contacts a map service and does not emulate Lens location permission or live OpenStreetMap requests. Use Crown turns or **Press** to switch its three cards.
- RainWatch has an explicit **Synthetic preview** setting with fictional London weather. It makes no weather-service request and does not emulate Lens location or speech permissions. Crown turns move through its home, 60-minute graph and hourly outlook; Crown press refreshes, starts graph-screen voice search or returns from the hourly view. Gallery targets are provided for all three screens.
- The preview renderer uses amber and cyan accents and scales Lens `number` text by its requested height. Glasses tones are monochrome; their hardware rendering will not show these preview colours.
- This does not emulate Lens permission prompts, GPS, physical sensors, speech capture, Bluetooth, iOS behavior, or glasses firmware. A live Aviationstack response can verify the provider request path, but cannot prove Lens network approval or physical glasses behavior.
- Confirm permissions, network access, and rendering in Lens and on the glasses before treating an app as working.

For Home Control-specific setup, see [the Home Control guide](../../apps/home-control/README.md).
