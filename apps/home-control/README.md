# Home Control

Hosted app for Lens and io-local glasses. It reads selected Home Assistant entities and provides switch folders, dedicated heating and alarm controls, and three glasses dashboard modes.

## Configure in Lens

Open **Glasses → Apps → Home Control → Set up**. Lens draws this form from `manifest.json`.

- Enter the home Home Assistant address and a long-lived access token.
- Optionally enter an away address. Lens build `202612301754` supports owner-entered Tailscale IPv4 (`100.64.0.0`–`100.127.255.255`), Tailscale IPv6 (`fd7a:115c:a1e0::/48`) and `.ts.net` addresses in an `address` field. The phone's Tailscale VPN must be active, and you must enable the exact address for this app in Lens. Older Lens builds may still need a subnet route to the Home Assistant LAN address.
- The published 0.2.0 setup form has older helper text saying direct Tailscale IPs are unsupported. That text predates the Lens update; follow the installed Lens build's address validation.
- Enter comma-separated entity IDs for other controls and read-only status items.
- Assign switch folders with pairs such as `switch.lounge=Living room, switch.desk=Office`.
- Select one climate entity for Heating and one alarm panel for Alarm.
- Choose Folders, Tiles or Quick for the glasses dashboard.
- Store an alarm code in the optional secret field only if that alarm panel needs one. If omitted, the app prompts on the glasses when an action needs it.

This RPK version still asks for entity IDs as text. Lens build `202612301754` adds app-populated pickers and folders, but Home Control has not yet been updated to use them. Only the chosen IDs are requested.

## Glasses dashboard

- **Folders** shows a scrollable list of switch folders, then configured Heating and Alarm items. Press a folder to open its controls.
- **Tiles** shows a two-column view. Crown movement scrolls through the complete list, including when there are more than two folders.
- **Quick** keeps Heating and Alarm pinned on the left, with folders and All off on the right. All off is confirmed and sends explicit off commands to supported devices that are currently on.

Switch actions check the latest state and send an explicit on/off service. Alarm and other actions require confirmation by default. If a write response is lost, the app does not resend it automatically.

## Build and test

From the repository root with Node.js 22.18 or newer:

```powershell
node --check apps/home-control/main.js
node --test apps/home-control/home-control.test.mjs
node tools/pack-rpk.mjs apps/home-control "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.2.0.rpk"
```

## Local RPK preview emulator

Run `node tools/rpk-emulator/server.mjs` from the repository root and open `http://127.0.0.1:4173`. Click **Load Home Control example** or choose any compatible io-local `.rpk` file. The emulator reads its `manifest.json` and `main.js` in memory, shows the glasses display and an approximate Lens iPhone setup form, then runs the app with **Run with these preview settings**. Use the Crown buttons or arrow keys and Enter to navigate; **Save PNG** exports the glasses frame. See the [emulator guide](../../tools/rpk-emulator/README.md) for full instructions and limitations.

Secret settings get fake values and cannot be edited. `iolocal.fetch` receives sample Home Assistant responses for the Home Control demo; unsupported requests fail. The worker cannot make live network requests. The phone form is a visual approximation based on the manifest and actual Lens setup behavior. This is not a Lens, Bluetooth or firmware emulator, so confirm final layout and behavior in Lens and on the glasses.

Enable the Home Assistant address in Lens when prompted, then open Apps on the glasses. The included tests use synthetic Home Assistant responses; a physical Lens/glasses install and real HA connection have not yet been verified for this release.
