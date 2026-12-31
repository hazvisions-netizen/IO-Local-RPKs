# IO-Local RPKs

This repository documents and develops hosted RPK apps for **io-local**, the iOS Lens app and glasses firmware project by [Nelssec](https://github.com/nelssec/io-local).

An io-local hosted RPK is a JavaScript app package that Lens runs on the iPhone and draws on the glasses. It is separate from a native RayNeo RApp and from apps for RayNeo stock firmware.

## Start here

- [RPK app development guide](docs/rpk-app-development.md) explains the package format, Lens setup forms, permissions, network access, security, testing and installation.
- [Apps](Apps.md) lists the currently published apps with emulator screenshots.
- [Home Control app](apps/home-control/README.md) is the current real app case study for Home Assistant.
- [Home Control RPK 0.2.0](Latest%20RPK%27s%20Developed%20%28Current%20Versions%29/Home%20Control/home-control-0.2.0.rpk) is the credential-free package for Lens.

## Apps

These previews show synthetic emulator data, not live Home Assistant or flight information.

### Home Control

**Aim:** View and control selected Home Assistant switches, heating and alarm functions from the glasses. Switches can be grouped into folders; the dashboard supports Folders, Tiles and Quick layouts. **pending major updates**

![Home Control dashboard preview](screenshots/apps/home-control-dashboard.png)

![Home Control heating screen preview](screenshots/apps/home-control-heating.png)

[Home Control setup and usage](apps/home-control/README.md) · [App catalogue](Apps.md)

### Flight Departures

**Aim:** Look up an airport by name, city or IATA code, then browse its departures on the glasses.

![Flight Departures board preview](screenshots/apps/flight-departures-board.png)

[Flight Departures setup and usage](apps/flight-departures/README.md) · [App catalogue](Apps.md)

### Trains

**Aim:** Search a UK station's live arrivals or direct departures to a destination, browse times, status and available platform information, and save favourite searches on the phone.

![Trains synthetic direct departures preview](screenshots/apps/trains-route-board.png)

[Trains setup and usage](apps/trains/README.md) · [App catalogue](Apps.md)

## Current Capabilities and Limitations

This is a snapshot of the hosted-app API, which is evolving. Check the [current io-local hosted-app guide](https://github.com/nelssec/io-local/blob/main/examples/hosted/README.md) against the Lens build you are using; capabilities and restrictions may change.

### RPKs can

- Run JavaScript inside Lens on the iPhone and draw a monochrome 540 × 220 glasses screen.
- Respond to Crown turns and presses, app lifecycle events, and settings changes.
- Use Lens-generated setup forms for text, secrets, numbers, switches, choices and device addresses.
- Keep app preferences in per-app storage and make network requests to destinations the user has enabled in Lens.
- Use the documented hosted `iolocal` APIs and a limited subset of `rapp` exports.

### RPKs currently cannot

- Run independently on the glasses; Lens on the iPhone must be connected.
- Access the microphone, location/GPS, compass, gyro, contacts, photos or arbitrary files through the hosted-app API.
- Build setup pickers dynamically from a service such as Home Assistant; manifest choices are fixed.
- Use the full native RayNeo RApp API or draw a full-colour interface with unrestricted images.

Network access is off until the user allows an app's declared destination. Internet hosts must use HTTPS; local-device addresses follow separate Lens checks. The emulator is only a preview and does not prove Lens permissions or physical-glasses behavior.

## Build and check Home Control

Use Node.js 22.18 or newer:

```powershell
node --check apps/home-control/main.js
node --test apps/home-control/home-control.test.mjs
node tools/pack-rpk.mjs apps/home-control "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.2.0.rpk"
```

The test uses fake Home Assistant data and a fake token. The checked-in RPK contains secret field declarations only; enter real credentials in the Lens setup form on your iPhone.

## RPK emulator

Run `node tools/rpk-emulator/server.mjs` and open `http://127.0.0.1:4173` to load a compatible RPK. It shows a glasses screen and an approximate Lens iPhone setup form. See the [RPK emulator guide](tools/rpk-emulator/README.md) for controls, security behavior, and limitations.

![IO-Local RPK emulator overview](screenshots/emulator-overview.png)

## Repository layout

```text
apps/       Current hosted app source, instructions/tests, and each app's previous-versions archive
docs/       General guides and dated lessons learned
Latest RPK's Developed (Current Versions)/<App>/  Only the latest reviewed RPK, checksum, and release notes
screenshots/  Emulator overview and current app preview screenshots
tools/      Packaging helpers and the standalone RPK emulator
```

When app behavior or Lens capabilities are learned, update the general guide and the relevant app notes in the same change. See [AGENTS.md](AGENTS.md) for repository maintenance rules.

### Flappy IO

**Aim:** Fly through the gaps on the 540 × 220 glasses display, score by passing pipes, and try to beat the best score saved on the phone. Press the glasses button to flap; turn the Crown to pause/resume or navigate the title and game-over screens.

![Flappy IO title screen emulator preview](screenshots/apps/flappy-io-title.png)

[Flappy IO setup and controls](apps/flappy-wings/README.md) · [App catalogue](Apps.md)
