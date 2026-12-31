# Home Control

Hosted Home Assistant controls for io-local glasses through Lens. Release `0.4.0` refreshes the Folders, Tiles and Quick dashboards while keeping switch controls, heating, alarm, and read-only home/away failover.

## Set it up in Lens

Open **Glasses → Apps → Home Control → Set up**.

1. Enter your Home Assistant home address and a long-lived access token. The token belongs in Lens's secret field; it is not part of the RPK.
2. Optionally enter an away address. Lens build `202612301754` accepts user-entered Tailscale IPv4, IPv6 and `.ts.net` targets. Keep Tailscale connected on the iPhone and enable the exact address for Home Control in Lens.
3. Tap **Test Home Assistant connection**. Lens reports whether the enabled home and away addresses answer. A failed test can mean the address is not enabled, the iPhone cannot reach it, or the token was rejected.
4. Tap **Devices to show** to load the Home Assistant entity list. Lens groups it by device type; tick the devices you want. The app offers supported entity IDs and friendly names from Home Assistant. If the list is empty, check the address, Lens network permission and token.
5. In **Switches and folders**, add, rename or remove folders and assign selected switch entities. Switches may be left outside a folder.
6. Choose one selected climate entity for **Heating** and one selected alarm panel for **Alarm**. These are dedicated dashboard items.
7. Choose **Folders**, **Tiles** or **Quick**, then save.

The app reads Home Assistant's state list only when you ask Lens to load devices. While running, it polls only selected entities plus the chosen Heating and Alarm entities. It does not save the full entity inventory. If access is denied or a request fails, setup displays a short status and error. Unavailable selected entities remain visible as unavailable on the glasses.

## Addresses and failover

The user enters and enables each exact address in Lens. For an away address over Tailscale, the iPhone's Tailscale VPN must be active. Home and away routes can serve reads with failover. Writes use one active route and are never retried automatically when the result may be unknown.

## Glasses controls

- **Folders** shows a scrollable folder and control list. Folders remain reachable when there are more than two.
- **Tiles** shows a scrollable two-column dashboard.
- **Quick** pins Heating and Alarm beside the folder/control list and confirmed **All off** action.
- Alarm and bulk actions require confirmation, with Cancel selected by default.

The refreshed home screen uses a compact mode header, clearer selected rows/cards and a separated connection/status footer. Crown navigation still spans the complete folder list in every mode.

## Voice search status

Home Control `0.4.0` does not request microphone or speech access. Upstream documents speech-text listening as a **Next build** capability, so it must not be used until the hosted-app build matrix lists it as released and the installed Lens version is confirmed. For a future voice-search release, Lens would need to ship and expose its documented listening permission/API; then add that permission to the manifest, explain that nearby speech is transcribed to text, start listening only from a user press, stop it after one search or when leaving the screen, and handle denial or unavailability visibly. The emulator cannot verify this capability.

## Build and synthetic checks

From the repository root with Node.js 22.18 or newer:

```powershell
node --check apps/home-control/main.js
node --test apps/home-control/home-control.test.mjs
node tools/pack-rpk.mjs apps/home-control "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.4.0.rpk"
```

The tests use synthetic Home Assistant responses. They do not prove that a real Lens install can reach a Home Assistant server or that a physical glasses display behaves as expected.

## Emulator preview

Run `node tools/rpk-emulator/server.mjs` from the repository root and open `http://127.0.0.1:4173`. Load the Home Control example to review the glasses layout and approximate phone form. Click **Save current screen to app gallery** to update the synthetic dashboard screenshot under `screenshots/apps/`. The emulator uses fake settings and Home Assistant fixtures. It does not run Lens `offer`/`action` callbacks, permission switches or Tailscale routing, so the dynamic device list and connection test must be checked in Lens itself. See the [emulator guide](../../tools/rpk-emulator/README.md).
