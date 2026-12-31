# Home Control RPKs

Each RPK here is a Lens hosted-app ZIP package. It has no publisher signature requirement. Review the matching source and checksum before installing.

## Home Control 0.2.0

- App ID: `local.haz.home-control`
- Built from `apps/home-control/` with `tools/pack-rpk.mjs`.
- Contains only `manifest.json` and `main.js`.
- The package declares Lens secret fields. It does not contain a real HA token or alarm code.
- The automated synthetic suite passes. Installation and real Home Assistant operation on physical glasses remain unverified.

Verify the archived copy on Windows:

```powershell
Get-FileHash "apps/home-control/previous-versions/0.2.0/home-control-0.2.0.rpk" -Algorithm SHA256
```
