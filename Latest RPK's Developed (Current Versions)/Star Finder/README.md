# Star Finder 0.1.6

**Aim:** Local sky map and approximate directional guide for stars, planets, the Moon and selected deep-sky objects.

**Package:** `star-finder-0.1.6.rpk`

**Features:** Launch-time forward calibration; live interpreted look bearing and transient turn indicator; corrected degree-per-second pitch integration; gyro deadband, smoothing and 5-degree compass threshold; +40-degree adjustable horizon correction; raw gyro axes by default with an inversion switch; optional reversible 180° compass interpretation; Crown-browsed object selection; press-started voice search; low-precision Neptune target.

**Previews:** Synthetic emulator screenshots are in `screenshots/apps/star-finder-*.png`. They show a fixed synthetic heading and manual sample location, not Lens sensors or real sky alignment.

The app is offline after installation. Position accuracy is limited by compact orbital approximations; integrated motion can drift. Neptune is too dim for unaided-eye viewing and is excluded from Tonight's visible list. Speech search requires the user to enable Lens Speech text and starts only after an explicit Crown press. The gyro inversion follows a verified Alien Intercept check on RayNeo IO; Star Finder itself still needs physical validation on the exact Lens/firmware.
