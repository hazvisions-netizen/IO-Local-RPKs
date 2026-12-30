# Home Control

Hosted app for Lens and io-local glasses. It reads selected Home Assistant entities and provides switch folders, dedicated heating and alarm controls, and three glasses dashboard modes.

## Configure in Lens

Open **Glasses → Apps → Home Control → Set up**. Lens draws this form from `manifest.json`.

- Enter the home Home Assistant address and a long-lived access token.
- Optionally enter an away address. For Tailscale, configure the phone to reach the HA LAN address through a subnet route. A direct `100.x` Tailscale IP is not accepted by the current Lens address policy.
- Enter comma-separated entity IDs for other controls and read-only status items.
- Assign switch folders with pairs such as `switch.lounge=Living room, switch.desk=Office`.
- Select one climate entity for Heating and one alarm panel for Alarm.
- Choose Folders, Tiles or Quick for the glasses dashboard.
- Store an alarm code in the optional secret field only if that alarm panel needs one. If omitted, the app prompts on the glasses when an action needs it.

Lens settings do not currently offer a live entity picker populated from Home Assistant, so these IDs are entered as text. Only the chosen IDs are requested.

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
node tools/pack-rpk.mjs apps/home-control "RPK's in development/Home Control/home-control-0.2.0.rpk"
```

## Local glasses preview

Run `node tools/home-control-preview.mjs` from the repository root and open `http://127.0.0.1:4173`. Choose a dashboard mode, then use the buttons or arrow keys and Enter to navigate. **Save screen PNG** exports the current frame. The preview runs the app JavaScript with sample entities and fake Home Assistant responses; it makes no live network calls and does not emulate Lens or the glasses firmware.

Enable the Home Assistant address in Lens when prompted, then open Apps on the glasses. The included tests use synthetic Home Assistant responses; a physical Lens/glasses install and real HA connection have not yet been verified for this release.
