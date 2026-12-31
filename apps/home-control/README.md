# Home Control

Hosted Home Assistant controls for io-local glasses through Lens. Release `0.5.0` keeps Folders, Tiles and Quick, and adds Room first, At a glance and Clean list. The home header can show a name you choose after “Home Control”.

## Set it up in Lens

Open **Glasses > Apps > Home Control > Set up**.

1. Enter your Home Assistant home address and a long-lived access token. The token belongs in Lens's secret field; it is not part of the RPK.
2. Optionally enter an away address. Lens build `202612301754` accepts user-entered Tailscale IPv4, IPv6 and `.ts.net` targets. Keep Tailscale connected on the iPhone and enable the exact address for Home Control in Lens.
3. Tap **Test Home Assistant connection**. Lens reports whether the enabled home and away addresses answer. A failed test can mean the address is not enabled, the iPhone cannot reach it, or the token was rejected.
4. Tap **Devices to show** to load the Home Assistant entity list. Lens groups it by device type; tick the devices you want. The app offers supported entity IDs and friendly names from Home Assistant. If the list is empty, check the address, Lens network permission and token.
5. In **Switches and folders**, add, rename or remove folders and assign selected switch entities. Switches may be left outside a folder.
6. Choose one selected climate entity for **Heating** and one selected alarm panel for **Alarm**. These are dedicated dashboard items.
7. Under **Glasses dashboard**, enter a home name (for example, “My Home”), select one of the six layouts and save.

The app reads Home Assistant's state list only when you ask Lens to load devices. While running, it polls only selected entities plus the chosen Heating and Alarm entities. It does not save the full entity inventory. If access is denied or a request fails, setup displays a short status and error. Unavailable selected entities remain visible as unavailable on the glasses.

## Addresses and failover

The user enters and enables each exact address in Lens. For an away address over Tailscale, the iPhone's Tailscale VPN must be active. Home and away routes can serve reads with failover. Writes use one active route and are never retried automatically when the result may be unknown.

## Glasses controls

- **Folders** shows a scrollable folder and control list.
- **Tiles** shows a scrollable two-column dashboard.
- **Quick** pins Heating and Alarm beside folders and confirmed **All off**.
- **Room first** keeps room navigation on the left and shows a summary of the selected room or control on the right.
- **At a glance** highlights Heating and Alarm above room summaries.
- **Clean list** uses a single scrollable list for dedicated controls and rooms.
- Every submenu includes a Back item. Alarm code entry has a BACK choice. Alarm and bulk actions require confirmation, with Cancel selected by default.

All six layouts use Crown scrolling across the complete item list, including when there are many folders. The home heading shows `Home Control · <your name>`.

## Voice search status

Home Control `0.5.0` does not request microphone or speech access, so voice search is not part of this release. The user's newer Lens changelog reports speech-text access behind its own switch, off by default; the upstream build table still says **Next build** even though its API guide now documents `iolocal.listen`. A future Home Control release can add voice search after checking the installed Lens API: start listening only from an explicit user press, explain that nearby speech is transcribed as text, handle permission denial, and stop promptly. The emulator does not simulate this permission.

## Build and synthetic checks

From the repository root with Node.js 22.18 or newer:

```powershell
node --check apps/home-control/main.js
node --test apps/home-control/home-control.test.mjs
node tools/pack-rpk.mjs apps/home-control "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.5.0.rpk"
```

The tests use synthetic Home Assistant responses. They do not prove real Home Assistant connectivity, Lens dynamic setup callbacks, Tailscale routing, or physical glasses behavior.

## Emulator preview

Run `node tools/rpk-emulator/server.mjs` from the repository root and open `http://127.0.0.1:4173`. Load Home Control and use fake settings and synthetic fixtures. Save a representative frame with **Save current screen to app gallery**. The emulator does not run Lens `offer`/`action` callbacks, permission switches or Tailscale routing; check dynamic device lists, connection test and routing in Lens. See the [emulator guide](../../tools/rpk-emulator/README.md).
