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

When developing inside the full io-local checkout, also run its hosted-app checker: `node examples/hosted/check.mjs examples/hosted/<app-folder>`. This checks the app against Lens's current manifest and API rules. It does not replace synthetic tests or real Lens/glasses checks.

## 4. Add a phone setup form

Lens builds the app's phone form from the `settings` array in `manifest.json`. As of Lens build `202612301754`, upstream documents these setting kinds:

| Kind | Use |
|---|---|
| `text` | Short, non-secret values such as entity IDs or a folder map |
| `secret` | API tokens and codes; no default value |
| `number` | Bounded numeric options with `min`, `max`, `step`, and optional `default` |
| `switch` | A true/false preference |
| `choice` | A fixed list of two to twenty options |
| `address` | An exact user-entered home LAN or Tailscale address, including private IPs and `.ts.net` names |
| `pick` | A single or multiple choice, optionally filled by the running app |
| `groups` | Named folders with selectable items, optionally filled by the running app |
| `action` | A button that asks the app to perform a phone-side operation |

Each field needs a unique `key`, a `label`, and a supported `kind`. Add a short help string when the expected format is not obvious. Validate values again in `main.js`; a phone form is not a substitute for runtime validation.

For app-populated lists, declare `"from": "app"` on a `pick`, `groups`, or compatible `choice`, then handle `iolocal.on('offer', ...)` and call `iolocal.settings.offer(key, items)`. This allows setup to query a permitted service such as Home Assistant on the phone and show returned devices or folders without requiring a glasses connection. An app can use `iolocal.settings.status(section, { text, tone })` for brief card status and `iolocal.on('action', ...)` for setup buttons. Organise fields with `subtitle` and `sections`. Follow the upstream guide's current field, item, time and call limits. Never include credentials, private addresses or personal data in offered items or status. Handle unavailable network, denied access, empty results and errors in the setup form.

These form and list features first appear in upstream's Lens build matrix at `202612301754`. That is a first-supported milestone, not the user's current build. The user reports Lens build `392923`; the supplied Lens changelog entry `1.0 (202612302023)` says it brings io-local firmware `261231.0412`. Keep Lens and glasses firmware identifiers distinct. Home Control `0.6.0` uses an on-demand Home Assistant entity offer, grouped entity selection, editable switch folders, dedicated climate/alarm choices and press-started speech navigation. Its synthetic tests cover callbacks and speech-driven navigation; the phone setup and permission flow still need a real Lens check.

## 5. Keep credentials and network access safe

- Never put a real token, password, or personal value in source, tests, build scripts, logs, or an RPK.
- Put user credentials in a Lens `secret` field. Lens stores it on the iPhone. `iolocal.settings.get()` gives the running app the secret so it can send an authenticated request.
- Do not save secrets in `iolocal.storage`. Save only harmless app preferences such as a selected item or dashboard mode.
- A secret can be sent only to an address the user enabled for that app. Declare internet destinations exactly in `networkHosts`; use `address` settings for supported home-network destinations.
- Prefer HTTPS. With plain HTTP, another device on the network can read the token.
- Keep requests narrow. Fetch only the records the user selected instead of downloading unrelated data.
- Do not log request headers, tokens, alarm codes, or response bodies that could contain private data.

In Lens build `202612301754`, `address` fields can target home LAN ranges and user-entered Tailscale addresses. Tailscale includes the `100.64.0.0/10` IPv4 range, `fd7a:115c:a1e0::/48` and `.ts.net` names. The phone's Tailscale VPN must be active. The owner types and enables the exact address; do not place Tailscale targets in `networkHosts`, `homeHosts` or a setting default. `networkHosts` is for exact internet HTTPS hosts. Lens checks destinations and redirects and does not pass a secret to a different destination. Prefer HTTPS; Lens may ask the owner to accept the fingerprint of a self-signed device certificate. See upstream's [network and device rules](https://github.com/nelssec/io-local/blob/main/examples/hosted/README.md#what-an-app-may-reach).

### Optional adapter on the user's home server

If a direct provider API is expensive, rate-limited or unavailable, offer an optional user-run home-server adapter. For example, [API Anything](https://github.com/goodnight000/api-anything) can learn a permitted website request, expose a named read operation and return a small JSON result for the RPK. The bridge can keep provider-specific parsing and any provider credential on the user's server, while Lens calls the user's configured HTTPS `address` with a bearer token stored as a Lens `secret`. The phone must enable that exact address; for a Tailscale address it must also have Tailscale connected.

Keep adapter operations narrow and read-only, limit response size and fields, and avoid a general-purpose URL proxy. Explain the required server setup, TLS, token creation, allowed source and failure modes in the app README. Respect the source website's terms, authentication, rate limits and anti-bot rules; do not bypass restrictions or imply that a bridge guarantees free or reliable access. Keep a direct API provider as a choice when it fits the app.

### Current Lens permission and sensor findings

The user reports Lens build `392923`. Their supplied release notes identify Lens `1.0 (202612302023)`, say it brings io-local firmware `261231.0412`, and announce app switches for location, heading, words and head movement. Each switch starts off. The same changelog says the permissions had not been tried on real glasses before that release. The upstream guide now documents the API and a `where-am-i` example, but its **Which build has what** table still marks these APIs **Next build**. Record this documentation mismatch and do not call the features hardware-verified.

The documented manifest permissions are `iolocal.location` (exact position, speed and course), `iolocal.location.coarse` (about 1 km, no speed/course), `iolocal.heading`, `iolocal.listen` and `iolocal.motion`. Use only the permission needed and handle its off/unavailable error. Location/heading/listening/motion stop when the app leaves the display; listening must be started from a user `press` handler and returns nearby speech as text, not audio. Tell users that nearby speech may be transcribed, stop listening/motion promptly, and never make nod/glance the sole confirmation for an irreversible action. Follow the upstream API guide and `where-am-i` example for current signatures; do not use the emulator as evidence for these permissions.

For speech, call `iolocal.listen.start()` directly within the explicit press handler. It starts capture; transcripts arrive through `iolocal.on('listen', ({ text, final, problem }) => ...)`. Handle `problem` and rejected/throwing starts, and stop on final text, problem, pause, or stop. Never start listening automatically on launch, Crown movement, or a timer. When speech helps navigation, let it identify a destination screen and require the usual explicit selection for actions.

The earlier Location Probe reported `navigator`, `navigator.geolocation` and `iolocal.location` unavailable in an older Lens build. Keep that result as historical only; it does not describe the newer reported release.

The new Lens changelog also lists `URL`, `URLSearchParams`, `btoa` and `atob`. The upstream build table has not been brought into line with that changelog, so note the evidence and verify the installed build when depending on them.

## 6. Use the hosted app API

The hosted screen is 540 × 220 pixels. The main calls are:

- `iolocal.draw(callback)` to replace the whole screen with a drawing.
- `iolocal.on('turn', handler)` and `iolocal.on('press', handler)` for Crown input.
- `iolocal.settings.get(key)` and `iolocal.settings.missing` for phone form values.
- In Lens build `202612301754`, `iolocal.settings.all()`, `iolocal.settings.offer()` and `iolocal.settings.status()` support setup data returned by the app.
- `iolocal.fetch(url, options)` for network calls that Lens has allowed.
- `iolocal.storage.get/set/remove/keys` for non-secret preferences saved on the phone.
- `iolocal.on('pause'/'resume'/'stop'/'settings', handler)` for app lifecycle and settings changes.
- `iolocal.listen.start()` and the `listen` event when the manifest declares `iolocal.listen`; invoke start only from a direct user press.
- `iolocal.calendar.next()`, when calendar permission is declared and enabled, and `iolocal.notice`, when notice permission is declared and enabled.

### Display refresh and hosted draw rate

The wearer reports that the physical glasses display can run at 60 FPS. Keep that separate from the hosted-app delivery limit: the current upstream guide says Lens sends at most 10 new screens per second, and may reduce that to 2 per second while walking, when either battery is below 20%, or when Motion is switched off. Calling `iolocal.draw()` more often does not increase delivered frames; Lens keeps only the newest screen. Treat 60 FPS as a panel capability, not proof that hosted RPKs can deliver 60 distinct frames per second. Profile on hardware and update this note if the upstream contract changes.

Use the upstream [hosted-app guide](https://github.com/nelssec/io-local/blob/main/examples/hosted/README.md) as the source for draw commands, setting kinds, APIs, permissions and limits. Check **Which build has what**, examples and release notes together; when they conflict, record the exact version labels and prefer neither silently. Do not assume this is the full native RApp SDK.

## 7. Make controls safe and predictable

- Read a device's current state before acting. If the state is unknown, unavailable, or changed since selection, refresh and ask the user to choose again.
- Give every submenu or detail screen a clear, reachable route back to its parent or main menu. Use an interaction the installed Lens build supports, such as a Back item, a documented gesture, or Crown navigation. Show a short hint, keep Back separate from ordinary selection, and verify it remains reachable after scrolling long lists.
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

This repository includes a standalone local emulator for inspecting compatible hosted RPK files. Run `node tools/rpk-emulator/server.mjs`, open `http://127.0.0.1:4173`, then load a local `.rpk` or the included Home Control example. It reads the manifest to show an approximate Lens iPhone setup form and runs the app script in a worker to draw its glasses screen. Secret fields use fake values; live network access is blocked. **Save current screen to app gallery** writes the current synthetic frame to that known app's screenshot file under `screenshots/apps/`. It is a useful layout and navigation preview, not a Lens or firmware emulator. See the [emulator guide](../tools/rpk-emulator/README.md) for complete instructions.

## 10. Home Control as a case study

The [Home Control app](../apps/home-control/) shows how to combine a phone setup form, Lens secret fields, HA REST requests, user folders for supported controls, separate boiler and air-conditioning climate selectors, alarm confirmation, alternate routes, and several glasses dashboard modes. Its split Clean Folder View keeps a scrollable folder/options list on the left and selected room contents or control details on the right. Keep the full root item list scrollable, render the current folder name on its detail screen, and return from an action to the screen where the user initiated it so another action remains possible. The app guide and tests live beside the app source; this general document explains reusable practices instead of hard-coding one person's Home Assistant configuration.

Home Control's switch, thermostat, and alarm behavior was carried forward from an earlier local prototype. That older checkout remains outside this repository. Its historical packer embedded a token in the package, so do not distribute that historical RPK as a credential-free build.

## Lessons learned

### 30 December 2026

- Keep only the current reviewed RPK in `Latest RPK's Developed (Current Versions)/<App>/`. Move each superseded RPK and its release notes/checksum to `apps/<app>/previous-versions/<version>/`; the packer skips this archive so old packages never enter a new build.
- Confirmed the intended target is an io-local hosted RPK, not a standalone native RayNeo RApp.
- The historical switch/thermostat smoke test passes with fake Home Assistant responses. This does not prove real Home Assistant access or physical glasses behavior.
- Lens can store app secrets on iPhone, so the package should read the secret from its `secret` setting rather than inject it at build time.
- At the time of the 30 December 2026 investigation, dynamic app-populated settings and direct Tailscale targets were not available in the tested Lens build. Upstream's later build matrix now documents both for build `202612301754`; see the 31 December update below.
- At the time of the 30 December 2026 investigation, Lens setup fields could not populate a dynamic device list from Home Assistant. Upstream now documents app-populated `pick` and `groups` fields in build `202612301754`. The current Home Control package has not yet adopted them.
- Keep multi-folder dashboards scrollable. A small-window drawing can show only a few rows/cards at a time while Crown selection still traverses the full item list.
- Include settings and dedicated controls in the same scrollable root list as folders. Test opening a folder and confirm its child items and explicit Back entry render; a header alone does not make the page navigable.
- After a reversible device action, keep the user on that device or folder screen. For climate controls, offer only modes supported by that entity, keep the main thermostat distinct from separately selected air conditioners, and reserve confirmations for alarm or bulk actions.
- Store group data separately from presentation labels. Reusing one object property for both a folder object and its display text can make a folder open with no devices.
- Bulk off should use explicit `turn_off` calls for devices currently on and should sit behind a confirmation step. Do not retry a write automatically when its result is unclear.
- A public third-party API plan may separate current live data from future schedules and may impose monthly quotas even when no per-second limit is published. Check the exact endpoint entitlement, terms, quota and coverage before committing an app to a provider; secret settings protect credentials in the RPK but do not change provider licensing or quota rules.
- `networkHosts` should contain only the external hostname needed by a hosted app. Keep API keys in Lens `secret` settings and avoid logging full request URLs when the provider authenticates with a query parameter.
- Keep emulator network access blocked by default. If a future emulator mode adds real upstream requests, scope it to an explicit per-app host allowlist, keep credentials temporary and in memory only, and clearly show the destination before the user opts in. Synthetic provider fixtures should be visibly labelled and remain outside the released RPK.
- Phone keyboard dictation into a manifest `text` setting was the available workaround in the earlier tested 30 December build. A newer user-provided Lens changelog reports opt-in sensor and speech permissions; the upstream guide's build matrix is stale, and real-glasses permission testing was explicitly absent from that release note.
- The National Rail Darwin Live Departure Board public JSON feed provides live UK arrival and departure board data, including scheduled/live times, service status and platform when available. The public board can filter departures to a destination; this does not replace the separately licensed Real Time Journey Planner for multi-leg route planning. Check Rail Data Marketplace terms, attribution, per-account quotas and current setup before using Darwin.
- Transitous is an optional no-token source for Trains. Use its current MOTIS API under `https://api.transitous.org/api/`: `/v1/geocode` for stops and `/v6/stoptimes` for boards. Do not copy older examples that still use `/v5/stoptimes`. Label each row as live only when the response marks it real-time; otherwise show timetable. Transitous is best effort, logs query URLs/IP/time under its privacy policy, and its policy requires the whole app to be public under an OSI-approved licence, a descriptive app/version/contact `User-Agent` (or eligible browser `Referer`), and visible source attribution. OpenStreetMap attribution rules also apply. Keep Darwin as a separate provider and don’t claim either provider is verified on glasses from emulator output.

### 31 December 2026 (initial findings; see the Lens changelog follow-up below)

- Public airport departure boards are not automatically reusable APIs. Keep airport-specific feeds out of a release until their endpoint, response schema, access rules, rate limits, and Lens reachability are verified. A public web board can be a useful reference without being a supported app data source.
- When one manifest text field cannot provide a dynamic airport picker, a static Crown menu can switch among known IATA codes inside the glasses. This still does not add microphone or voice-recognition access; iPhone keyboard dictation remains separate.
- A user-hosted HTTPS adapter can be an optional RPK data source when the underlying site has no public API. Keep its bearer credential in a Lens `secret`, its URL in a user-configured `address`, require HTTPS, and document that reverse-engineered page requests can break or be disallowed. A Lens `address` is not a wildcard internet permission. Build `202612301754` supports owner-entered Tailscale targets; older builds may still require a LAN address through a configured subnet route.
- Upstream's hosted-app guide now lists Lens build `202612301754` as adding app-populated `pick`/`groups`, setup cards, actions/status, notices, and user-entered Tailscale addresses. Update app manifests to use those phone GUI features only after confirming the user's Lens build; do not hard-code Tailscale targets.
- At the time of this initial check, the upstream build matrix marked location, heading, listening and motion as **Next build** despite documenting the API. This was superseded by the newer Lens changelog reported below; keep explicit per-app permissions and user-facing explanations, and do not claim physical-glasses validation.
- App-populated setup lists can make Home Control entity selection easier: fetch only the Home Assistant domains needed, use `settings.offer()` to populate groups/picks, and show connection status with `settings.status()`. Update the Home Control release and emulator support separately before claiming this is shipped.
- Flight Departures `0.8.2` offers Aviationstack, the optional user-run API Anything bridge, or Airportia's unauthenticated read-only MCP board. Airportia returns up to 20 flights around now, refreshes its data about every 10 minutes, and rate-limits calls; it is not a future timetable and must not be used for automated bulk requests. Reuse the negotiated MCP session for routine board refreshes and reinitialize once if the server expires it. Normalize nested destination and scheduled-time objects before rendering, show a dedicated Gate column with an em dash when gate data is missing, keep long status/terminal descriptions within their column, and filter the loaded board locally from a press-started speech query. Keep refreshes tied to normal user activity. Its hostname must be declared in `networkHosts`, and its output must be exercised with synthetic fixtures rather than emulator live requests.
- Flight Departures `0.8.2` starts airport and destination speech only from an explicit Crown menu selection, consumes one `listen` event per action, stops promptly and uses the transcript only as a query. Nearest-airport lookup asks for one location fix and never starts a watcher. Queued refresh handling must preserve airport changes made while a provider request is busy. The test suite checks this with synthetic sensors and provider responses; Lens build `392923`, Lens release `1.0 (202612302023)` and firmware `261231.0412` remain distinct identifiers, and the upstream build table still labels sensor APIs **Next build**. These APIs need real Lens and glasses verification.
- The Flight Departures app-populated airport picker uses IATA codes, so each provider receives the same normalized selection. Direct Tailscale targets belong in a user-entered `address` setting; do not put them in manifest host lists or defaults.
- Emulator fixtures for app-populated `pick`/`choice` settings must be scoped by both package ID and setting key. A generic `pick` fallback can show unrelated app data (for example, Home Control entities in the Trains station picker) and make a preview misleading. Keep the fixture labelled synthetic and test that other apps' values never appear.
- A glasses menu should expose a clear way to revise a configured selection. Trains now opens an in-app origin picker and preserves the chosen destination on route searches, avoiding a return to phone setup just to change one endpoint.
- Home Control `0.3.0` implemented an on-demand entity offer from `/api/states`, grouped by supported device domain, plus a phone-side connection action and status. The list is filtered before being offered, and normal runtime polling is limited to the chosen entities. Test the dynamic picker, folder editor, and address permission behavior in the installed Lens build; the local emulator does not emulate those callbacks or Tailscale routing.
- Home Control `0.6.0` declares `iolocal.listen` and starts speech only after the user presses **Voice search**. The transcript only opens a matching navigation result; it does not issue Home Assistant actions or confirm them. The synthetic tests cover the event flow, but the upstream build matrix still says **Next build**, so verify speech permission and recognition on Lens and glasses.
- Home Control `0.4.0` refreshes its compact glasses dashboard with mode-specific header, clearer card/row selection, and a dedicated status footer while preserving Folders, Tiles, Quick, and full-list Crown navigation. UI screenshots from the emulator remain synthetic layout previews, not evidence of Lens setup callbacks, voice permission, Tailscale routing, or physical glasses rendering.
- Home Control `0.6.0` keeps all six dashboard modes, a user-set home name and explicit back choices, and adds press-started speech navigation. It requests only `iolocal.listen`; transcripts can open a folder, device, Heating or Alarm screen but never send an action. Tests use synthetic transcripts and do not prove Lens permission support.
- Every app release belongs in both the root README's Apps section and `Apps.md`. Include its current version, aim, representative synthetic screenshot and a link to setup instructions; check that screenshot paths exist before publishing.

### Lens changelog follow-up

- User reports Lens build `392923`. The supplied changelog displays Lens `1.0 (202612302023)` and says it brings io-local firmware `261231.0412`; keep these identifiers distinct in docs.
- The changelog announces opt-in per-app switches for location, heading, words and head movement, all off by default, and says none of these permissions had been tried on real glasses before that build. The upstream guide documents permission names and APIs but its build table still says **Next build**. Cite this mismatch until upstream updates its table; test each permission on the installed Lens and glasses before claiming it works.
- Trains `1.6.0` adds optional Transitous timetables while keeping Darwin as the default, and retains documented `iolocal.listen` for speech-to-text. It starts one search from an explicit Crown press, treats returned text as a query, handles denial/unavailability and stops promptly. Its synthetic tests exercise app logic only; the emulator does not prove provider reachability or the Lens permission switch/recognition.
- Trains does not need precise/coarse location, heading or motion. Consider privacy exposure, ongoing battery cost and glasses interaction before adding a sensor; never use head movement for irreversible confirmation.
- The changelog also lists `URL`, `URLSearchParams`, `btoa` and `atob`. Verify them against the installed Lens before app code depends on them.
- Upstream now provides `examples/hosted/check.mjs`; run it for apps built inside the io-local checkout in addition to local tests and RPK inspection. It does not replace device testing.

## Preparing a GitHub Pages site

Before publishing a Pages site, verify commands from a clean checkout, add the guide to the Pages navigation, and review the published tree for private addresses, tokens, machine logs, and credential-bearing old build artifacts.

### Emulator parity check for hosted apps

- The RPK preview worker must preserve regular-expression escapes inside its generated template literal; an unescaped slash can turn a valid fixture route into a worker parse error. Keep `iolocal.storage` methods promise-based in the emulator, matching Lens so `get()` can be awaited or chained. These are emulator compatibility requirements and do not add app permissions.
- Lens validates drawing commands at runtime. Use only the four documented tones (`trace`, `quiet`, `text`, `peak`) and text sizes 16, 19 or 22; values such as `normal` or `dim` can make the app fail during its first draw. Keep shape options to the documented `tone` and `width` fields, and add a source-level test that rejects unsupported tones.
- Do not register an assumed `back` event. The documented hosted-app event list does not include one, and an unknown event can stop an app from launching. Put a **Back** item in the Crown navigation and test its route from every nested screen.
- A passing syntax or unit test does not guarantee a successful Lens launch. After packaging, load the RPK in the local emulator, run it, and inspect the live screen for an app error before release. The emulator still cannot validate Lens permissions or physical sensor behavior.
- The hosted motion sample is `[ax, ay, az, gx, gy, gz]`: acceleration is in g and gyro rates are already degrees per second, on right/ahead/up axes. Integrate those rates directly; multiplying by `180 / Math.PI` again saturates small head turns. Ask the wearer to set a neutral forward pose before motion begins, and clear integrated yaw whenever a fresh absolute heading arrives so the compass and gyro do not count the same turn twice. A live heading plus transient left/right indicator helps diagnose the physical sensor on device.
- Validate gyro signs against screen movement on the glasses before tuning sensitivity. The verified Alien Intercept hardware check found looking right moved the aim left and looking up moved it down, so both integrated yaw and pitch had to be inverted for that tested setup. Star Finder `0.1.6` defaults to raw axes at the user's request and exposes an inversion switch. Physical axis names in the API do not guarantee intuitive UI directions. Test left, right, up and down independently; do not treat synthetic emulator input as evidence of sensor orientation.
- Reduce visible aiming jitter with a small gyro-rate deadband and smoothing, and ignore small compass changes until they accumulate to a 5-degree threshold from the last accepted bearing. Verify stillness noise and deliberate movement on glasses; synthetic event tests establish code behavior only, not the actual sensor noise floor.
- Keep a signed, adjustable vertical horizon offset separate from gyro sensitivity. Star Finder `0.1.6` starts at +40 degrees based on the user's phone star-tracker comparison, with positive values shifting the plotted sky down. Treat that offset as user-specific until confirmed on the glasses.
- Keep a reversible Normal/Reversed 180° heading option when hardware output may differ from the documented facing direction. The hosted-app API describes `heading.degrees` as the direction the wearer faces, but synthetic previews cannot prove the glasses' physical compass orientation. Show the interpreted heading in the app so a wearer can compare it with a known direction.
- Add dim planets to the finder only with an explicit visibility caveat. For example, Neptune can be a directional target, but should not appear in an unaided-eye **Visible now** list.
