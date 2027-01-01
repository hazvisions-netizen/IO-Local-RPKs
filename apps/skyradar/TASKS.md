# SkyRadar development tasks

## Implemented in 0.1.5

- [x] Three switchable 540 × 220 monochrome cards: Radar View, Sky View and Nearby Aircraft.
- [x] Radar View defaults to pointing-up orientation and rotates with compass heading plus relative head yaw.
- [x] Sky View pitch increases when the wearer looks up.
- [x] Nearby aircraft selection, Aircraft Details, approximate Find Aircraft guidance and a reachable Back to Radar item.
- [x] Geographic distance, bearing, approximate elevation and slant-distance calculations with manual-coordinate fallback.
- [x] ADS-B.lol and ADS-B.fi bounded position requests, plus user-entered HTTPS tar1090 receiver mode.
- [x] Optional selected-aircraft ADS-B.lol route hint, clearly marked unverified.
- [x] Quota-conscious 3/5/10 minute refresh choices, stale-record filtering, sort/range/unit settings and synthetic preview.
- [x] Synthetic tests, package, and emulator previews.

## Device validation

- [ ] Verify location, heading, motion permission handling and exact motion axis mapping in the installed Lens build.
- [ ] Check compass calibration, relative aiming drift, display readability and Crown navigation on physical glasses.
- [ ] Verify the selected public provider's Lens network grant and the receiver's user-entered address flow on device.
- [ ] Compare sample route hints with observed aircraft and keep them labelled unverified.
- [ ] Confirm the 3 minute request cadence and provider 429 recovery on device.

## Known data limits

- [ ] ADS-B does not provide confirmed airline, passenger flight number, or origin and destination. Route hints are historical callsign associations and may be wrong.
- [ ] No live physical-glasses test was performed for this release.
- [ ] ADS-B.fi is restricted to personal, non-commercial use; ADS-B.lol quota terms can change.
