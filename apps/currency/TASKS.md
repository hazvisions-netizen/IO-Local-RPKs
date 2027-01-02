# Currency development tasks

## Implemented in the current source

- [x] Lens-hosted app manifest, phone currency selection and restricted network hosts.
- [x] Frankfurter v2 daily reference rates, cached EUR-base rate table and local pair calculations.
- [x] Explicit Crown-press speech activation, interim transcript display, waveform, deterministic commands and currency clarification.
- [x] Crown amount adjustment, quick presets, swap, dynamic currency choices, reference table and favourites.
- [x] Travel Mode with user-triggered coarse location suggestion and confirmation, fee estimate and bill/tip split.
- [x] Local recent history, clear/disable controls and repeat-last-conversion state.
- [x] Synthetic parser, math, offline, stale-rate, fee/tip, Crown and speech tests.
- [x] Emulator registration and synthetic screenshot targets.

## Release checks

- [x] Run the tests, pack and inspect the RPK and checksums.
- [x] Capture the converter emulator screenshot with only synthetic rate fixtures.
- [x] Check the final app interface in the emulator for layout and errors.
- [ ] Verify speech recognition and its permission switch in the installed Lens release; synthetic transcript events do not verify microphone recognition.
- [ ] Verify coarse location permission, Nominatim response, disclosure and country suggestion in Lens.
- [ ] Confirm Lens setup currency choices, supported currency coverage and physical RayNeo IO rendering.
- [x] Review changed files and package for personal data and secrets before the Currency-only commit and push.
