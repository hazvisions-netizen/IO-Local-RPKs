# Home Control 0.6.0

- App ID: `local.haz.home-control`.
- Keeps all six dashboard layouts, editable home name, back navigation, Heating and Alarm controls, and confirmed alarm/bulk actions with Cancel selected by default.
- Adds voice navigation to matching folders, devices, Heating and Alarm screens. It requests only `iolocal.listen`, starts after the user presses **Voice search**, and never sends an action based on speech.
- Built from `apps/home-control/`; package contains only `manifest.json` and `main.js`, with no credentials or user-configured home name.
- Synthetic tests cover transcript selection, permission/error paths and that speech navigation sends no device command. These tests do not verify Lens permission or speech recognition.
- Emulator screenshot uses synthetic Home Assistant data and is a layout preview only. Lens permission behavior, dynamic setup callbacks, Tailscale routing, and physical-glasses behavior remain for device checks.
- Supersedes 0.5.0, archived under `apps/home-control/previous-versions/0.5.0/`.

Verify on Windows:

```powershell
Get-FileHash "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.6.0.rpk" -Algorithm SHA256
```
