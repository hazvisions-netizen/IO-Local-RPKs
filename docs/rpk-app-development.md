# Creating RPK Apps for io-local

A practical guide to making hosted `.rpk` apps for the io-local glasses platform. It is written so another developer can build an app from a clean checkout, understand the limits, test it, and install it through Lens. Keep the dated lessons section current as we learn more. This guide lives in the [IO-Local-RPKs repository](https://github.com/hazvisions-netizen/IO-Local-RPKs), which can later be linked from [io-local](https://github.com/nelssec/io-local) or published with GitHub Pages.

## 1. Know which app you are building

An io-local hosted app is a JavaScript package run by Lens on the iPhone. The iPhone talks to the glasses and sends them the app's drawings. The glasses run the io-local firmware. This is separate from a native RayNeo RApp and separate from an app for RayNeo's stock firmware.

A hosted app folder contains at least:

```text
my-app/
  manifest.json
  main.js
```

The manifest identifies the app and declares its phone setup fields and network hosts. The JavaScript uses the `iolocal` API provided by Lens.

## 2. Set up the project

Use Node.js 22.18 or newer. No RayNeo RApp SDK is needed to create a hosted app. The [IO-Local-RPKs repository](https://github.com/hazvisions-netizen/IO-Local-RPKs) keeps reusable documentation, examples and a small packer separate from a full io-local source checkout.

1. Read `examples/hosted/README.md` in the io-local checkout.
2. Start from a small hosted example that matches the feature you need.
3. Create a new folder under `apps/` with `manifest.json` and `main.js` (or under `examples/hosted/` if working directly in the io-local source tree).
4. Give the app a stable, unique `package` name and a version. Keep the package name stable for updates so Lens can associate the saved data with the replacement.
5. Declare only the capabilities and destinations the app needs.

## 3. Build the RPK

This repository includes a deterministic packer. From its root:

```sh
node tools/pack-rpk.mjs apps/my-app "Latest RPK's Developed (Current Versions)/My App/my-app-1.0.0.rpk"
```

This writes the named RPK inside that app's folder. The RPK is a ZIP archive containing the app files. It does not need a publisher signature for Lens hosted apps. If working inside the io-local source checkout instead, `node examples/hosted/pack.mjs build/hosted examples/hosted/my-app` writes `build/hosted/my-app.rpk`.

Before installation:

```sh
node --check apps/my-app/main.js
```

If the app has a synthetic test, run it too. Inspect the archive listing and manifest. Never treat a successful pack as proof that a service, phone, or glasses works in the real world.

## 4. Add a phone setup form

Lens builds the app's phone form from the `settings` array in `manifest.json`. It currently supports:

| Kind | Use |
|---|---|
| `text` | Short, non-secret values such as entity IDs or a folder map |
| `secret` | API tokens and codes; no default value |
| `number` | Bounded numeric options with `min`, `max`, `step`, and optional `default` |
| `switch` | A true/false preference |
| `choice` | A fixed list of two to twenty options |
| `address` | A device address on the home network |

Each field needs a unique `key`, a `label`, and a supported `kind`. Add a short help string when the expected format is not obvious. Validate values again in `main.js`; a phone form is not a substitute for runtime validation.

The settings choices are declared in the package. They cannot query an API to populate dynamic entity pickers. If users must choose from a changing inventory, provide a clear entity-ID field or a supported in-app selection flow and document the limitation.

## 5. Keep credentials and network access safe

- Never put a real token, password, or personal value in source, tests, build scripts, logs, or an RPK.
- Put user credentials in a Lens `secret` field. Lens stores it on the iPhone. `iolocal.settings.get()` gives the running app the secret so it can send an authenticated request.
- Do not save secrets in `iolocal.storage`. Save only harmless app preferences such as a selected item or dashboard mode.
- A secret can be sent only to an address the user enabled for that app. Declare internet destinations exactly in `networkHosts`; use `address` settings for supported home-network destinations.
- Prefer HTTPS. With plain HTTP, another device on the network can read the token.
- Keep requests narrow. Fetch only the records the user selected instead of downloading unrelated data.
- Do not log request headers, tokens, alarm codes, or response bodies that could contain private data.

Home-network `address` fields can reach the RFC1918 LAN ranges (10/8, 172.16/12, and 192.168/16) and supported private IPv6 ranges. A direct Tailscale `100.x` address is not treated as a private LAN address by the current Lens network policy. For an away connection, a phone can use a LAN address reached through a Tailscale subnet route, provided that route and the phone's Tailscale connection are configured.

### Current Lens permission and sensor findings

Lens currently offers hosted apps two user-controlled capability groups: calendar access and approved network destinations. It does not expose location, compass, gyroscope, accelerometer, or microphone APIs to RPKs. A Location Probe tested on a phone and glasses on 2026-12-30 reported `navigator`, `navigator.geolocation`, and `iolocal.location` as unavailable. Lens using a capability internally does not mean hosted apps can use it. Recheck this against the Lens build under test; new capabilities need explicit app declarations, user consent, and a documented RPK API.

## 6. Use the hosted app API

The hosted screen is 540 × 220 pixels. The main calls are:

- `iolocal.draw(callback)` to replace the whole screen with a drawing.
- `iolocal.on('turn', handler)` and `iolocal.on('press', handler)` for Crown input.
- `iolocal.settings.get(key)` and `iolocal.settings.missing` for phone form values.
- `iolocal.fetch(url, options)` for network calls that Lens has allowed.
- `iolocal.storage.get/set/remove/keys` for non-secret preferences saved on the phone.
- `iolocal.on('pause'/'resume'/'stop'/'settings', handler)` for app lifecycle and settings changes.

Use the installed `examples/hosted/README.md` as the source of truth for draw commands, API details, resource limits, and the current Lens version. Do not assume this API is the full native RApp SDK.

## 7. Make controls safe and predictable

- Read a device's current state before acting. If the state is unknown, unavailable, or changed since selection, refresh and ask the user to choose again.
- Use an explicit desired action such as `turn_on` or `turn_off` instead of a blind toggle when the current state is known.
- Ask for confirmation before alarm and other consequential actions. Make Cancel the default choice and expire confirmation after a short period.
- If a command request loses its response, its result is unknown. Do not send it again automatically; refresh the device state and explain what happened.
- Poll only while the app is active, and refresh at a reasonable interval.
- Keep Crown movement and selection stable while values update. Avoid rebuilding lists when only a status string changes.

## 8. Test and install

Use a fake `iolocal` harness for deterministic tests of parsing, navigation, API calls, error handling, and state changes. Use fake credentials in tests. A test should assert the request method, route, and payload without printing secret values.

Lens installation options:

1. Build the RPK into the relay's `build/hosted/` directory and open **Lens → Glasses → Apps → Look on my computer**.
2. Open the `.rpk` from Files or the iOS share sheet.
3. In Lens, complete the app's setup form and explicitly enable each requested address.
4. On the glasses, open **Apps** and launch the hosted app.

Check the Lens logs and the app's visible state. Verify network access and Home Assistant service calls separately. Only claim a phone or glasses behavior after checking it on that device.

## 9. Preview an RPK locally

This repository includes a standalone local emulator for inspecting compatible hosted RPK files. Run `node tools/rpk-emulator/server.mjs`, open `http://127.0.0.1:4173`, then load a local `.rpk` or the included Home Control example. It reads the manifest to show an approximate Lens iPhone setup form and runs the app script in a worker to draw its glasses screen. Secret fields use fake values; live network access is blocked. It is a useful layout and navigation preview, not a Lens or firmware emulator. See the [emulator guide](../tools/rpk-emulator/README.md) for complete instructions.

## 10. Home Control as a case study

The [Home Control app](../apps/home-control/) shows how to combine a phone setup form, Lens secret fields, HA REST requests, switch folders, a heating control, alarm confirmation, alternate routes, and several glasses dashboard modes. The app guide and tests live beside the app source; this general document explains reusable practices instead of hard-coding one person's Home Assistant configuration.

Home Control's switch, thermostat, and alarm behavior was carried forward from an earlier local prototype. That older checkout remains outside this repository. Its historical packer embedded a token in the package, so do not distribute that historical RPK as a credential-free build.

## Lessons learned

### 30 December 2026

- Keep only the current reviewed RPK in `Latest RPK's Developed (Current Versions)/<App>/`. Move each superseded RPK and its release notes/checksum to `apps/<app>/previous-versions/<version>/`; the packer skips this archive so old packages never enter a new build.
- Confirmed the intended target is an io-local hosted RPK, not a standalone native RayNeo RApp.
- The historical switch/thermostat smoke test passes with fake Home Assistant responses. This does not prove real Home Assistant access or physical glasses behavior.
- Lens can store app secrets on iPhone, so the package should read the secret from its `secret` setting rather than inject it at build time.
- Lens settings are declared in the manifest and cannot dynamically fill options from Home Assistant. Use clear entity-ID setup fields unless Lens adds a supported dynamic picker.
- Current Lens network policy does not accept direct Tailscale `100.x` targets as private LAN addresses. A Tailscale subnet route to the HA LAN address is the supported route to test.
- Lens setup fields are declared in the manifest. A `choice` field can select a dashboard mode, but it cannot populate a dynamic device list from Home Assistant; use clear text fields for entity IDs and document this limit.
- Keep multi-folder dashboards scrollable. A small-window drawing can show only a few rows/cards at a time while Crown selection still traverses the full item list.
- Store group data separately from presentation labels. Reusing one object property for both a folder object and its display text can make a folder open with no devices.
- Bulk off should use explicit `turn_off` calls for devices currently on and should sit behind a confirmation step. Do not retry a write automatically when its result is unclear.
- A public third-party API plan may separate current live data from future schedules and may impose monthly quotas even when no per-second limit is published. Check the exact endpoint entitlement, terms, quota and coverage before committing an app to a provider; secret settings protect credentials in the RPK but do not change provider licensing or quota rules.
- `networkHosts` should contain only the external hostname needed by a hosted app. Keep API keys in Lens `secret` settings and avoid logging full request URLs when the provider authenticates with a query parameter.
- Keep emulator network access blocked by default. If a future emulator mode adds real upstream requests, scope it to an explicit per-app host allowlist, keep credentials temporary and in memory only, and clearly show the destination before the user opts in. Synthetic provider fixtures should be visibly labelled and remain outside the released RPK.
- Phone keyboard dictation into a manifest `text` setting is distinct from an RPK microphone API. Do not claim in-app speech recognition or location-based airport detection unless the installed Lens build exposes and documents those capabilities.
- The National Rail Darwin Live Departure Board public JSON feed provides live UK arrival and departure board data, including scheduled/live times, service status and platform when available. The public board can filter departures to a destination; this does not replace the separately licensed Real Time Journey Planner for multi-leg route planning. Check Rail Data Marketplace terms, attribution, per-account quotas and current setup before using Darwin.

### 31 December 2026

- Public airport departure boards are not automatically reusable APIs. Keep airport-specific feeds out of a release until their endpoint, response schema, access rules, rate limits, and Lens reachability are verified. A public web board can be a useful reference without being a supported app data source.
- When one manifest text field cannot provide a dynamic airport picker, a static Crown menu can switch among known IATA codes inside the glasses. This still does not add microphone or voice-recognition access; iPhone keyboard dictation remains separate.
- A user-hosted HTTPS adapter can be an optional RPK data source when the underlying site has no public API. Keep its bearer credential in a Lens `secret`, its URL in a user-configured `address`, require HTTPS, and document that reverse-engineered page requests can break or be disallowed. A Lens `address` is not a wildcard internet permission; direct Tailscale `100.x` targets remain unsupported, so test a trusted HTTPS LAN address through the phone's subnet route.

## Preparing a GitHub Pages site

Before publishing a Pages site, verify commands from a clean checkout, add the guide to the Pages navigation, and review the published tree for private addresses, tokens, machine logs, and credential-bearing old build artifacts.

### Emulator parity check for hosted apps

- The RPK preview worker must preserve regular-expression escapes inside its generated template literal; an unescaped slash can turn a valid fixture route into a worker parse error. Keep `iolocal.storage` methods promise-based in the emulator, matching Lens so `get()` can be awaited or chained. These are emulator compatibility requirements and do not add app permissions.
