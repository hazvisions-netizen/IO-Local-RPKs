# Repository instructions

## Purpose

This repository documents and develops JavaScript hosted RPK apps for io-local firmware running with the Lens iPhone app. It is not a RayNeo native RApp project. Keep the local project tree aligned with this repository; do not add a full io-local checkout here.

## Communication and scope

- Keep user-facing replies short, direct and easy to scan. Lead with the result or next action; use brief paragraphs and small lists.
- Make the smallest complete change that solves the request. Read the relevant code first, reuse what is already available, and avoid unrequested features, abstractions and dependencies.
- Keep required security, error handling, accessibility and validation. Concise work must still finish the requested task.

## Layout

- `apps/<app>/`: current app manifest, JavaScript, app instructions and focused synthetic tests. Keep superseded release packages and their notes/checksums in `apps/<app>/previous-versions/<version>/`.
- `docs/`: general RPK development guide and lessons that apply across apps.
- `tools/`: small reusable packaging and validation helpers.
- `tools/rpk-emulator/`: standalone local browser emulator for hosted RPKs. Its `README.md` has the run instructions, controls, and limits.
- `Latest RPK's Developed (Current Versions)/<App>/`: only the latest reviewed `.rpk` for that app, plus its checksum and concise release notes. Remove the superseded package from this folder when replacing it; archive it under `apps/<app>/previous-versions/<version>/` first.
- Keep only current source files at the root of `apps/<app>/`. The packer must exclude `previous-versions/` so archived packages and snapshots never get bundled into a new RPK.
- Keep an **Apps** section in the root `README.md` and list every current app there, including games such as Flappy IO. For each app include its aim, current version, a representative emulator screenshot and a link to its instructions or catalogue entry. Keep `Apps.md` as the full catalogue of currently published apps with each app's aim, version, instructions, latest RPK and screenshots; update both pages whenever an app is added or its current release changes.
- When an app is created or its visible glasses UI changes, run it in `tools/rpk-emulator/` with synthetic preview data and save representative glasses-screen screenshots as `screenshots/apps/<app>-<screen>.png`. Refresh the relevant images when an app version or layout changes. Keep `screenshots/emulator-overview.png` as the general emulator example.
- Use the emulator's **Save current screen to app gallery** button to update a known app's fixed gallery screenshot target; keep the ordinary **Save PNG** download available too. Only use fake settings and synthetic services.
- The local emulator is not Lens: until implemented, do not claim it previews app-populated `pick`/`groups`, `offer`/`action` setup flows, Tailscale routing, permission switches, notices or sensor APIs. Add explicit synthetic behavior and tests before using emulator output as evidence for those features.
- Screenshots must use fake settings and synthetic services only. Check screenshots for real names, addresses, entity inventories, API keys and other personal or secret data before pushing. Label screenshots as emulator previews; they do not prove physical-glasses behavior.
- Before using a Lens capability, check the upstream hosted-app guide, examples and build table, plus the installed Lens release notes. If the table conflicts with a newer release note or sample, document the exact build identifiers and discrepancy; do not treat a stale `Next build` row as current truth or claim device validation without testing.
- For phone setup that depends on live app data, prefer Lens `pick`/`groups` with `from: "app"` and populate them with `iolocal.settings.offer()` from an `offer` handler. Use `action` for an explicit phone-side operation, `settings.status()` for brief card status, and `sections`/`subtitle` for form layout. Follow upstream item, field, time and call limits and handle failures visibly.
- Declare every optional capability in manifest `permissions` and handle denied/unavailable errors. The Lens changelog for user-reported build `392923` says apps can request location, heading, speech text and head movement, each behind its own Lens switch and off by default. Current upstream API docs name `iolocal.location`, `iolocal.location.coarse`, `iolocal.heading`, `iolocal.listen` and `iolocal.motion`; the upstream build table still labels them `Next build`, so record this mismatch and verify the installed app/firmware before relying on exact behavior. Keep Lens build `392923`, Lens release `1.0 (202612302023)`, and io-local firmware `261231.0412` as distinct identifiers. Location, heading, speech text and motion are privacy-sensitive; only use them while needed and explain what data is read. Start speech only from an explicit user `press`; `listen.start()` starts capture and transcript arrives via the `listen` event. Handle denied/unavailable access and stop listening/motion when no longer needed. Never use nod or glance input as confirmation for an irreversible action.
- Trains `1.6.1` uses only `iolocal.listen`: begin one speech-text search after the explicit Crown menu item press, use the transcript only as a search query, handle denied/unavailable access and stop the listener promptly. Do not add location, heading or motion to the rail board; it has no useful dependency on those sensors. Darwin remains the default provider; Transitous is an optional best-effort timetable provider with per-row real-time labels, a public-policy-required identifying User-Agent, source attribution and no embedded token. Publish the whole app under an OSI-approved licence before using Transitous beyond prototype testing.
- Run the upstream hosted-app checker when available (`node examples/hosted/check.mjs <app-folder>`) alongside this repository's local tests and packer. A checker passing does not replace Lens or glasses testing.
- Every nested glasses screen must provide a clear, reachable way back to its parent or main menu. Choose a back action supported by the app and Lens build, such as a visible Back item, a documented gesture or Crown navigation. Keep it distinct from ordinary selection and announce it in the screen hints; test it from each submenu and after scrolling long lists.
- Treat the upstream hosted-app API as an allowlist: `iolocal.on()` supports only documented event names; do not assume a `back` event exists. Implement return navigation as a visible, Crown-reachable item unless the exact installed build documents another action.
- The hosted-app motion sample is `[ax, ay, az, gx, gy, gz]`: acceleration is in g and gyro rates are already degrees per second, on right/ahead/up axes. Do not multiply gyro values by `180 / Math.PI`. Calibrate a neutral forward pose before integrating motion, use fresh absolute heading events to reset integrated yaw, and show a live heading/turn indicator so sensor direction is diagnosable.
- Gyroscope axis signs and the mapping from raw axes to screen motion must be checked on the actual glasses. The verified Alien Intercept check found yaw reversed (looking right moved aim left) and pitch reversed (looking up moved aim down); invert both integrated axes for that tested setup. Star Finder `0.1.6` defaults to raw axes at the user's request and exposes an inversion switch. Do not assume documented physical axis names imply the desired screen direction. Verify right, left, up and down on-device before tuning sensitivity, and keep emulator-only sensor results out of hardware claims.
- Reduce Star Finder aiming jitter with a 5-degree deadband on accepted absolute heading changes and a 2 degrees/second gyro rate deadband plus smoothing. Keep sub-threshold heading changes relative to the last accepted heading so small consecutive changes can accumulate to the threshold. Test sub-threshold noise, threshold crossing and deliberate movement; emulator checks do not validate real sensor noise.
- Keep pitch alignment separate from gyro sensitivity and yaw mapping. Star Finder's signed horizon correction shifts plotted altitude, currently defaulting to +40 degrees for the user's observed tracker discrepancy; label the sign and make the offset adjustable. Treat this phone-tracker comparison as user-reported alignment, not general RayNeo hardware validation.
- Drawing tones are exactly `trace`, `quiet`, `text` and `peak`. Do not pass presentation words such as `normal` or `dim`; Lens rejects unsupported tone values at draw time. Keep text sizes to the documented 16, 19 and 22, and use only documented drawing options. Add a source-level regression check for tones and launch each changed RPK in the emulator after packaging.
- Upstream first documents user-entered home LAN and Tailscale targets, including private IPs and `.ts.net` names, in Lens build `202612301754`. The user must type and enable the exact address; never put Tailscale addresses in `networkHosts`, `homeHosts` or a default. Check the upstream rules and the installed Lens build before diagnosing address failures.
- When a direct third-party API is costly, rate-limited or unavailable, consider an optional adapter on the user's own home server (for example, API Anything) that fetches an allowed source and returns only the small data shape the app needs. Use a narrowly scoped read-only operation, HTTPS, a Lens `secret` for its bearer token and a user-entered `address`; never embed server addresses or credentials in the RPK. Respect the source site's terms and access rules; do not bypass authentication, paywalls, anti-bot controls or rate limits. Keep direct API support where useful and explain the server setup and limitations in the app README.

## Security

- Never commit tokens, passwords, real Home Assistant entity inventories, local addresses, private logs or credential-bearing packages.
- Declare secrets with Lens `secret` settings and read them at runtime through `iolocal.settings.get()`.
- Do not read a secret from disk during packaging or embed one in source, tests, logs or RPKs.
- Use only fake credentials in tests. Inspect each release package before committing it.
- Before every GitHub push, scan all changed files and every changed RPK for API keys, access tokens, passwords, private keys, Tailscale IP addresses and Tailscale DNS names. Treat matches as a stop condition until verified safe; do not push secrets.
- In the same pre-push scan, check changed files and RPK contents for personal data, including real names, email addresses, phone numbers, home or network addresses, account names, device identifiers, and private entity lists or logs. Keep only clearly intentional public project information and generic examples; stop and remove or replace accidental personal data before pushing.
- Every app that needs credentials or other private setup values must include a README or equivalent user instructions explaining how to add them after download through the supported setup flow. Never put the real values in those instructions.
- Keep local upstream checkouts and private development files outside this repository.

## Home Control

- Preserve package ID `local.haz.home-control` for updates; increase the version for a release.
- The manifest declares separate home and away addresses, token and alarm-code secrets, selected entity IDs, control folders, a boiler thermostat, up to two air conditioners, Alarm, refresh interval, optional home name and six dashboard choices. Home Control `0.6.1` defaults to the scrollable split Clean Folder View (folders/options left, selected folder devices or control details right), shows the main thermostat's current temperature and folder names in headers, and keeps folder/device actions on their current screen. It fills entity lists on demand with Lens `offer` callbacks, provides a connection test action, and requests only `iolocal.listen` for press-started screen navigation. Speech must never trigger an HA write or replace alarm/bulk confirmation. Dynamic Lens callbacks, speech permissions, and physical-glasses rendering still need device checks.
- Lens setup forms can ask the running app to populate `pick` and `groups` values dynamically using `from: "app"` and `iolocal.settings.offer()`. For Home Assistant device selection, use this flow when the installed Lens build supports it; retain a clear fallback/error state if the app cannot reach Home Assistant. Do not claim this is already implemented in the current Home Control release unless that app is updated and tested.
- Home Assistant route failover is for reads. Never retry a write automatically when its response is ambiguous.
- Confirm alarm and bulk actions. Keep Cancel as the default selection.
- The Clean Folder View should include folders, Heating + AC, Alarm and app/settings items in one scrollable root list; crown scrolling must reach every item even when there are many folders. Folder screens must render their devices and a Back item. After a control action, return to that same screen so the user can repeat or reverse the action manually.
- Lens build `202612301754` is the upstream-documented first build for user-entered Tailscale `address` targets (`100.64.0.0/10`, `fd7a:115c:a1e0::/48` or `.ts.net`), not the user's current reported Lens build. Confirm the phone's Tailscale VPN is active and the exact address is enabled in Lens. Tailscale values must stay user-entered; do not bake them into the manifest or package.
- The RPK emulator runs only on `127.0.0.1`, executes loaded apps in an isolated worker and blocks live network access. Secret values must stay fake and non-editable. Keep the Home Assistant fixture generic and clearly label Lens/firmware limits.

## Flight Departures

- Flight Departures `0.8.2` supports Aviationstack, optional user-run API Anything, and Airportia's free read-only MCP board. Airportia provides up to 20 departures around now, refreshes data about every 10 minutes, is rate limited, and forbids automated bulk use. Reuse a negotiated MCP session between normal refreshes and reinitialize once if the session expires; the emulator and local tests must use synthetic data. Normalize nested destination and scheduled-time objects before display, keep destination filtering local to the loaded board, show a dedicated Gate column with an em dash when gate data is absent, and keep long status/terminal descriptions inside the destination column.
- `iolocal.listen` and `iolocal.location` are opt-in and start only after explicit menu selection. Speech uses one `listen` event and stops promptly; location requests one fix only. Keep denied, unavailable, empty and timeout messages visible while old flight rows remain on screen. If a provider refresh is already busy when the selected airport changes, queue a follow-up refresh for the latest selection.
- Keep the build matrix mismatch documented: current upstream docs still call sensor APIs **Next build**, while the user reports Lens build `392923`, Lens release `1.0 (202612302023)`, and io-local firmware `261231.0412`. These are distinct identifiers; synthetic validation is not Lens or glasses validation.

## Build and validation

From the repository root, using Node.js 22.18 or newer:

```powershell
node --check apps/home-control/main.js
node --test apps/home-control/home-control.test.mjs
node tools/pack-rpk.mjs apps/home-control "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.6.1.rpk"
node --check apps/trains/main.js
node --test apps/trains/trains.test.mjs
node tools/pack-rpk.mjs apps/trains "Latest RPK's Developed (Current Versions)/Trains/trains-1.6.1.rpk"
node --check apps/flight-departures/main.js
node --test apps/flight-departures/flight-departures.test.mjs
node tools/pack-rpk.mjs apps/flight-departures "Latest RPK's Developed (Current Versions)/Flight Departures/flight-departures-0.8.2.rpk"
node --check tools/rpk-emulator/server.mjs
node --check tools/rpk-emulator/emulator.js
```

For visual review, run `node tools/rpk-emulator/server.mjs` and open `http://127.0.0.1:4173`. Read `tools/rpk-emulator/README.md` before using it, and keep app-specific usage notes in the relevant app README.

After packaging, inspect the archive contents and manifest, check that no secret value is present, then update the release checksum and notes. Synthetic tests do not prove real Home Assistant connectivity or physical glasses behavior; report those separately.

## Git workflow

- The user has authorised pushing updates to `https://github.com/hazvisions-netizen/IO-Local-RPKs`, branch `main`.
- Use Git author name `HazAI` in this repository.
- Before every push, check the working tree and diff, run the proportionate checks above, and confirm no private values or old credential-bearing package entered the commit.
- Check that each credential-requiring app has clear post-download setup instructions before pushing it.
- Update the guide or app notes with new lessons learned as part of the change.
- Commit only repository files. Never force-push or overwrite remote work.
