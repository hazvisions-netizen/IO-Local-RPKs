# Home Control 0.3.0

- App ID: `local.haz.home-control`
- Uses Lens build `202612301754` app-populated entity choices, switch folders, a connection test action and card status.
- Retains home/away read failover and Folders, Tiles and Quick glasses dashboards.
- Built from `apps/home-control/`; the RPK contains only `manifest.json` and `main.js`.
- Lens `secret` settings are declared for the Home Assistant token and optional alarm code. No real values are included.
- Seven Home Control synthetic tests and the emulator worker parse check pass. Dynamic setup callbacks, real Home Assistant access and physical glasses behavior still need testing in Lens.

Verify on Windows:

```powershell
Get-FileHash "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.3.0.rpk" -Algorithm SHA256
```
