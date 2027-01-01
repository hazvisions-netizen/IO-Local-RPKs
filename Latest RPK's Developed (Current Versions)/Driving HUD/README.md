# Driving HUD 0.1.4

**Aim:** Show GPS speed, mapped limits and upcoming bends across three glasses cards. Phone setup now offers substantially smaller speed and speed-limit sizes, with Small selected by default. Compass direction and heading source remain visible.

**Package:** `driving-hud-0.1.4.rpk`

**Previews:** Speed First, Road Preview and Quiet Glance are saved under `screenshots/apps/driving-hud-*.png` (emulator, synthetic data only).

Road matching tolerates GPS position drift, prefers the last matched road when it remains nearby and briefly retains a nearby result during map lookup misses. Road data comes directly from the public Britain and Ireland Overpass endpoint without a key or bridge. Live endpoint and physical-glasses behaviour still need device verification.
