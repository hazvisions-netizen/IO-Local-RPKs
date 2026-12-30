# IO-Local RPKs

This repository documents and develops hosted RPK apps for **io-local**, the iOS Lens app and glasses firmware project by [Nelssec](https://github.com/nelssec/io-local).

An io-local hosted RPK is a JavaScript app package that Lens runs on the iPhone and draws on the glasses. It is separate from a native RayNeo RApp and from apps for RayNeo stock firmware.

## Start here

- [RPK app development guide](docs/rpk-app-development.md) explains the package format, Lens setup forms, permissions, network access, security, testing and installation.
- [Home Control app](apps/home-control/README.md) is the current real app case study for Home Assistant.
- [Home Control RPK 0.2.0](Latest%20RPK%27s%20Developed%20%28Current%20Versions%29/Home%20Control/home-control-0.2.0.rpk) is the credential-free package for Lens.

## Build and check Home Control

Use Node.js 22.18 or newer:

```powershell
node --check apps/home-control/main.js
node --test apps/home-control/home-control.test.mjs
node tools/pack-rpk.mjs apps/home-control "Latest RPK's Developed (Current Versions)/Home Control/home-control-0.2.0.rpk"
```

The test uses fake Home Assistant data and a fake token. The checked-in RPK contains secret field declarations only; enter real credentials in the Lens setup form on your iPhone.

## Preview the glasses UI

Run `node tools/rpk-preview.mjs` and open `http://127.0.0.1:4173` to load any compatible RPK. It shows the glasses frame and a manifest-generated Lens iPhone setup preview. [Usage and limits](apps/home-control/README.md#local-rpk-preview-emulator). It runs locally with network blocked.

## Repository layout

```text
apps/       Hosted app source and app-specific instructions/tests
docs/       General guides and dated lessons learned
Latest RPK's Developed (Current Versions)/<App>/  Reviewed, versioned RPK packages and checksums
tools/      Small reusable pack/build helpers
```

When app behavior or Lens capabilities are learned, update the general guide and the relevant app notes in the same change. See [AGENTS.md](AGENTS.md) for repository maintenance rules.
