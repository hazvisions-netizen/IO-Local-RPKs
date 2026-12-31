# Home Control 0.6.6

- App ID: `local.haz.home-control`.
- Keeps all seven dashboard layouts, makes the scrollable split Clean Folder View the default (folders/options left, selected folder contents or control details right), shows the folder name on folder screens and the main thermostat temperature in every header, and preserves confirmed alarm/bulk actions with Cancel selected by default.
- Adds a Heating + AC list for the boiler thermostat and up to two separately selected air conditioners. HVAC mode and target changes remain on the selected unit screen. Device actions also remain in context so the user can toggle again before using Back.
- Fixes folder screens so their device rows and Back item render. The phone's Controls and folders setting accepts supported lights and other controls as well as switches.
- Adds voice navigation to matching folders, devices, Heating and Alarm screens. It requests only `iolocal.listen`, starts after the user presses **Voice search**, and never sends an action based on speech.
- Built from `apps/home-control/`; package contains only `manifest.json` and `main.js`, with no credentials or user-configured home name.
- Synthetic tests cover transcript selection, permission/error paths and that speech navigation sends no device command. These tests do not verify Lens permission or speech recognition.
- Emulator screenshot uses synthetic Home Assistant data and is a layout preview only. Lens permission behavior, dynamic setup callbacks, Tailscale routing, and physical-glasses behavior remain for device checks.
- The folder preview now removes the redundant dashboard subtitle, gives the selected folder more space for device names, shows per-device on/off/unavailable state contrast, and adds Crown action guidance inside folders. The footer reports connection state and last update time.
- Adds a right-pointing arrow beside the selected folder or option in the split dashboard.
- Adds the Folder Wheel dashboard: a curved five-choice view, a larger centred selection, and Crown wraparound.
- Animates each one-step Crown turn around the wheel and places a single inward-pointing arrow before the centred label; removes the misaligned selection box.
- Removes the curved wheel guide line so it cannot pass through the folder labels. Keeps the right detail panel on the newly selected item through the whole animation.
- Fixes folder toggles so the refreshed ON/OFF state appears immediately in the open folder. Adds a right-pointing arrow beside the selected folder device; normal device presses toggle immediately by default. Alarm and bulk confirmations remain required.
- Lets the user try Disarm without entering an app PIN when none is saved. Home Assistant still decides whether a code-free request is allowed, and action confirmation remains required.
- The Folder Wheel screenshot is an emulator preview using synthetic data; it does not establish Lens or physical-glasses behavior.
- Supersedes 0.6.5, archived under `apps/home-control/previous-versions/0.6.5/`.

Verify on Windows:

```powershell
Get-FileHash "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.6.6.rpk" -Algorithm SHA256
```
