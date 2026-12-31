# Home Control 0.5.0

- App ID: `local.haz.home-control`.
- Keeps the existing Folders, Tiles and Quick dashboards and adds Room first, At a glance and Clean list as selectable layouts.
- Adds a Lens setup home-name field, rendered after “Home Control” in the dashboard header.
- Adds explicit back navigation in submenus, including a BACK choice in alarm-code entry. Alarm and bulk action confirmation remains Cancel-first.
- Preserves Home Assistant folder, Heating and Alarm controls, Lens-populated setup choices, secret token/code settings and read-only address failover.
- Built from `apps/home-control/`; the RPK contains only `manifest.json` and `main.js`. It contains no credentials or user-configured home name.
- Focused synthetic tests cover the new layouts and nested back navigation. The app gallery dashboard screenshot was refreshed in the emulator with fake settings and synthetic Home Assistant data; it is a visual preview only.
- Dynamic Lens callbacks, Tailscale routing and physical-glasses behavior still require device checks.

Verify on Windows:

```powershell
Get-FileHash "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.5.0.rpk" -Algorithm SHA256
```
