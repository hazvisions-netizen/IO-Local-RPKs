# MeasureKit development tasks

## Phase 1: sensor diagnostics and mandatory calibration

- [x] Create a standalone Lens hosted RPK manifest and local-only phone settings.
- [x] Check live accelerometer/gyro samples, smoothing, stability and permission errors.
- [x] Require standing or seated eye-height configuration before calibration can finish.
- [x] Capture neutral, down, up and return-to-neutral readings; validate direction and drift.
- [x] Add optional known-distance pitch verification and persist calibration locally.
- [ ] Validate all wizard steps, axis signs, motion stability and permission-denied flow on Lens and physical glasses.

## Phase 2: angle and spirit level

- [x] Add gravity-referenced pitch/roll spirit level with lock and two-point angle capture.
- [x] Use calibrated heading for horizontal and combined angular separation when available.
- [ ] Test heading wraparound, sensor drift, leveling and display behavior on hardware.

## Phase 3: distance and height

- [x] Add level-ground distance from configured eye height and down angle.
- [x] Add two-point height estimation requiring a manually entered horizontal distance.
- [ ] Validate against physical reference distances, heights, shallow angles and eye-height profiles.

## Phase 4: width, slope, area and volume

- [x] Add width estimation using a known distance and calibrated heading to two edges.
- [x] Add rectangular area and volume calculations from phone-entered dimensions.
- [x] Calculate external slope from entered rise and run; do not infer surface slope from gaze.
- [x] Add metric/imperial controls, separate standing/seated eye-height profiles and imperial conversion handling.

## Phase 5: history, UI and release

- [x] Store, reopen, rename and confirm deletion of local measurement history.
- [ ] Capture synthetic emulator screenshots for the wizard, level, result and history views.
- [x] Run focused app tests, hosted-app checker and package inspection.
- [ ] Capture emulator gallery screenshots; the current browser's preview controls rejected automated clicks.
- [ ] Verify phone setup, storage, sensor permission behavior and physical-glasses rendering.
- [ ] Publish the app and verify publication only after release checks pass.
