# Home Control

Hosted Home Assistant controls for io-local glasses through Lens. Release `0.6.6` fixes folder device actions so the displayed state refreshes after a toggle, and adds a clear arrow beside the selected device. Ordinary device presses toggle immediately by default; alarm and bulk actions still require confirmation. Folder Wheel remains a separate seventh dashboard, with one inward-pointing arrow before the selected label and no guide line crossing the text.

## Set it up in Lens

Open **Glasses > Apps > Home Control > Set up**.

1. Enter your Home Assistant home address and a long-lived access token. The token belongs in Lens's secret field; it is not part of the RPK.
2. Optionally enter an away address. Lens build `202612301754` accepts user-entered Tailscale IPv4, IPv6 and `.ts.net` targets. Keep Tailscale connected on the iPhone and enable the exact address for Home Control in Lens.
3. Tap **Test Home Assistant connection**. Lens reports whether the enabled home and away addresses answer. A failed test can mean the address is not enabled, the iPhone cannot reach it, or the token was rejected.
4. Tap **Devices to show** to load the Home Assistant entity list. Lens groups it by device type; tick the devices you want. The app offers supported entity IDs and friendly names from Home Assistant. If the list is empty, check the address, Lens network permission and token.
5. In **Controls and folders**, add, rename or remove folders and assign selected switches, lights, fans and other supported controls. Controls you leave unassigned appear under their normal device group.
6. Choose your boiler thermostat under **Main heating thermostat**, up to two other climate devices under **Air conditioning units**, and one selected alarm panel under **Alarm**. The thermostat supplies the header temperature; all selected climate devices appear in Heating + AC.
7. Under **Glasses dashboard**, enter a home name (for example, “My Home”), select one of the seven layouts and save.

The app reads Home Assistant's state list only when you ask Lens to load devices. While running, it polls only selected entities plus the chosen Heating and Alarm entities. It does not save the full entity inventory. If access is denied or a request fails, setup displays a short status and error. Unavailable selected entities remain visible as unavailable on the glasses.

## Addresses and failover

The user enters and enables each exact address in Lens. For an away address over Tailscale, the iPhone's Tailscale VPN must be active. Home and away routes can serve reads with failover. Writes use one active route and are never retried automatically when the result may be unknown.

## Glasses controls

- **Folders** shows a scrollable folder and control list.
- **Tiles** shows a scrollable two-column dashboard.
- **Quick** pins Heating and Alarm beside folders and confirmed **All off**.
- **Clean Folder View** is the default split screen: Crown-scroll the folders and options on the left, with an arrow beside the selected item, and see the selected folder's devices or the selected control's details on the right. Crown through every folder, Heating + AC, Alarm, Voice search, Refresh and More settings; it does not stop at the first screenful.
- **Folder Wheel** places the focused choice in the middle of a curved wheel, with larger text than nearby choices. Crown turns animate through the list and wrap at both ends. One inward-pointing arrow sits before the selected label; press opens the centred choice.
- **Folder screens** show a right-pointing arrow to the left of the selected device. Press toggles normal controls immediately by default; **Confirm every action** can opt into an extra confirmation step. Alarm and All off always remain confirmed.
- **At a glance** highlights Heating and Alarm above folder summaries.
- **Clean list** uses a single scrollable list for dedicated controls and folders.
- Every submenu includes a Back item. Alarm code entry has a BACK choice. Alarm and bulk actions require confirmation, with Cancel selected by default.

Disarm does not open alarm code entry when no alarm PIN is saved in Lens; it still asks for action confirmation. If the Home Assistant panel itself requires a PIN, it may reject a code-free disarm request.

All seven layouts use Crown scrolling across the complete item list, including when there are many folders. Inside a folder, its name appears in the header and its devices remain selectable. Device and climate actions return to the same control screen after completion, so you can change the state again; use the visible Back item to leave. The home heading shows `Home Control · <your name>` and the main thermostat's current temperature (or `TEMP --` when it is unavailable).

Heating + AC opens one list containing the main boiler thermostat and up to two air conditioners. Choose a unit to see its supported HVAC modes, target temperature controls and power action. After changing a setting, the app stays on that unit. Back returns directly to the home dashboard.

## Voice search status

Home Control `0.6.6` requests only `iolocal.listen`. On the glasses, scroll to **Voice search** and press to start one transcription. Say a folder/device name, “heating”, or “alarm”; choose a result to open its screen. Speech never toggles a device, changes heating, arms/disarms the alarm, or confirms any action. Alarm and bulk actions always require confirmation; enable **Confirm every action** to add confirmation for ordinary controls.

Lens may transcribe nearby speech while listening. The feature is opt-in in Lens and starts only after the explicit press; the app stops listening after a final transcript, a problem, app pause, or app stop. If permission is denied or unavailable, Home Control shows an error and normal Crown navigation remains available. Speech text is not intentionally saved.

Location and compass heading do not help locate already selected Home Assistant entities. Head movement could add another navigation input, but Crown scrolling already works and nods can occur while walking; it would add interaction ambiguity without making controls safer. Home Control therefore does not request location, heading or motion. Head movement never confirms alarm, bulk, or device actions.

The user reports installed Lens build `392923`. The supplied changelog identifies Lens `1.0 (202612302023)` and says it brings io-local firmware `261231.0412`; these identifiers are distinct. The upstream hosted-app guide and `where-am-i` example document speech, but the guide's build table still labels the APIs **Next build**. This discrepancy is unresolved; no permission behavior is claimed as verified on Lens or glasses. The emulator does not simulate this permission.

## Build and synthetic checks

From the repository root with Node.js 22.18 or newer:

```powershell
node --check apps/home-control/main.js
node --test apps/home-control/home-control.test.mjs
node tools/pack-rpk.mjs apps/home-control "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.6.6.rpk"
```

The tests use synthetic Home Assistant responses. They do not prove real Home Assistant connectivity, Lens dynamic setup callbacks, Tailscale routing, or physical glasses behavior.

## Emulator preview

Run `node tools/rpk-emulator/server.mjs` from the repository root and open `http://127.0.0.1:4173`. Load Home Control and use fake settings and synthetic fixtures. Save a representative frame with **Save current screen to app gallery**. The emulator does not run Lens `offer`/`action` callbacks, permission switches or Tailscale routing; check dynamic device lists, connection test and routing in Lens. See the [emulator guide](../../tools/rpk-emulator/README.md).

![Home Control Folder Wheel emulator preview](../../screenshots/apps/home-control-folder-wheel.png)

![Home Control folder controls emulator preview](../../screenshots/apps/home-control-folder.png)
