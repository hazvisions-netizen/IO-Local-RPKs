# Driving HUD 0.1.5

**Aim:** Show GPS speed, mapped limits and upcoming bends across three glasses cards. The perspective road now reaches the lower edge of the glasses view and places the vehicle marker in the UK left lane.

**Package:** `driving-hud-0.1.5.rpk`

**Previews:** Speed First, Road Preview and Quiet Glance are saved under `screenshots/apps/driving-hud-*.png` (emulator, synthetic data only).

Road matching tolerates GPS position drift, prefers the last matched road when it remains nearby and briefly retains a nearby result during map lookup misses. Road data comes directly from the public Britain and Ireland Overpass endpoint without a key or bridge. Live endpoint and physical-glasses behaviour still need device verification.
