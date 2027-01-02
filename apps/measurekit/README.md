# MeasureKit

MeasureKit is an offline Lens hosted RPK for recreational angle and geometry estimates on RayNeo IO glasses. It is not a native RayNeo RApp and does not use a camera, LiDAR, network service, account or subscription.

## First launch and setup

1. In Lens, allow **Head movement**. **Heading** is also used for horizontal angle and width; without a working calibrated heading those modes report that the reference is unavailable.
2. In the Lens phone setup form, enter standing eye height from the floor to your eyes (not total body height). Choose centimetres, metres or feet. A separate seated profile can be entered and selected in the calibration wizard.
3. Hold still for the sensor check. Then look at a distant level reference, look down, look up, and return to neutral. Use a steady comfortable movement; no exact down or up angle is assumed.
4. Optionally enter a known horizontal distance to a mark on level ground and aim at it during the verification step. This checks the pitch reference and applies a correction when the result is within the wizard's rejection threshold.

Calibration is stored in Lens app storage. Recalibrate after moving/reseating the glasses or when readings appear inconsistent. Raw motion is stopped when Lens pauses or stops the app. Core calculations work offline.

## Tools and assumptions

- **Spirit level** displays pitch and roll of the glasses, relative to gravity and the calibrated neutral direction. It is not a measurement of a surface the wearer is looking at.
- **Angle** captures two viewing directions. Vertical separation uses gravity-referenced pitch; horizontal and combined separation are included only when calibrated heading is available.
- **Ground distance** estimates horizontal distance as eye height divided by the tangent of the downward angle. It assumes level ground and rejects angles outside 8 to 75 degrees.
- **Height** requires a manually entered horizontal distance and two captures, from the object's base to its top. It assumes a vertical object and level geometry.
- **Width** requires a manually entered distance and calibrated heading to the left and right edges. It assumes the object is centred on the forward direction and both edges are at the entered distance.
- **Slope** calculates an external surface angle and percentage gradient from a known horizontal run and vertical rise. The spirit level's gradient is the glasses' own pitch only.
- **Area** and **volume** multiply manually entered rectangular dimensions. They do not reconstruct rooms or arbitrary objects.
- **Saved readings** use local Lens storage. Open an item to view it, rename it using the phone form's measurement-name field, or select Delete and confirm. Lens hosted apps have no documented companion export or general keyboard input API; names and numeric inputs are supplied in the phone setup form.

Measurement settings use metric or imperial units. Eye height supports cm, m, or separate feet and inches. Results are estimates, not precision measurements. Sensor bias, glasses fit, heading quality, target geometry and ground slope can all change results. Do not use MeasureKit for structural engineering, surveying, construction safety or other safety-critical decisions.

## API and validation limits

The current upstream hosted-app guide documents raw `iolocal.motion` samples as `[ax, ay, az, gx, gy, gz]`, acceleration in g, gyro rates in degrees per second, with gravity-derived pitch `atan2(ay, hypot(ax, az))` and roll `atan2(-ax, az)`. There is no documented quaternion stream in that guide. MeasureKit uses static gravity samples for pitch/roll and gyro magnitude to reject moving samples; it does not integrate gyro for absolute pitch. The upstream build table still labels motion and heading **Next build**, while the reported Lens release notes list permission switches. Confirm the installed Lens and firmware before relying on these capabilities.

The local emulator can preview the UI and inject synthetic motion. Its synthetic joystick is not Lens permission, gravity, heading, stability or glasses validation. Physical axis direction, sensor repeatability, phone form behavior, storage quota, response rate and measurement errors have not yet been verified on hardware.

## Development

See [TASKS.md](TASKS.md) for the scoped development plan. Run `node --check apps/measurekit/main.js` and `node --test apps/measurekit/measurekit.test.mjs`; build with `node tools/pack-rpk.mjs apps/measurekit "Latest RPK's Developed (Current Versions)/MeasureKit/measurekit-0.1.0.rpk"`.
