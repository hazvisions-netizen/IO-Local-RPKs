# Flappy IO

A compact monochrome flap game for the 540 × 220 io-local glasses display. Fly between the pipes, score by passing them, and keep a best score on this iPhone.

## Controls

- **Turn the Crown:** flap during play; choose Play or How to Play on the title screen.
- **Press the glasses button:** select a title option, pause or resume gameplay, return from How to Play, or restart after a crash.
- **Turn the Crown after a crash:** return to the title screen.

Version 1.5.0 keeps 20 frames per second and pipes at 7 pixels per tick. A second flap within 450 ms gets a small extra lift; falling stays quick for demanding timing. It requests no network access or permissions. Best score is stored with `iolocal.storage` under `bestScore`.

## Install in Lens

Open the current RPK from Files or the iOS share sheet, or use Lens > Glasses > Apps > Look on my computer. Start Flappy IO from Apps. Lens must be connected to the glasses. The repository emulator preview is approximate; test input timing and pause behavior on the target Lens build.

## Build and checks

From the repository root:

```powershell
node --check apps/flappy-wings/main.js
node --test apps/flappy-wings/flappy-wings.test.mjs
node tools/pack-rpk.mjs apps/flappy-wings "Latest RPK's Developed (Current Versions)/Flappy IO/flappy-io-1.5.0.rpk"
```
