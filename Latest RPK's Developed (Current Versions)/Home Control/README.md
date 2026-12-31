# Home Control 0.4.0

- App ID: `local.haz.home-control`.
- Refreshed the 540 × 220 dashboard styling for Folders, Tiles and Quick modes, retaining Crown navigation, dedicated Heating and Alarm entries, and Cancel-first confirmations.
- Keeps Lens app-populated device/group choices, separate home and away addresses, read-only failover, secret token/code settings, and selected-entity polling.
- Speech search is not included. Upstream marks speech-text listening as Next build, and this environment cannot inspect the Lens version installed on the iPhone.
- Built from `apps/home-control/`; the RPK contains only `manifest.json` and `main.js`. No real credentials are included.
- Seven Home Control synthetic tests pass. Emulator visual review and screenshot refresh could not be completed because the local emulator port was unreachable from the available browser/UI session. Dynamic Lens callbacks, real Home Assistant access, Tailscale routing, and physical glasses rendering still need device checks.

Verify on Windows:

```powershell
Get-FileHash "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.4.0.rpk" -Algorithm SHA256
```
