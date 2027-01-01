# GyroPaint task list

## Phase 1: head-controlled drawing prototype

- [x] Create standalone hosted RPK app and declare motion/heading permissions.
- [x] Implement heading-relative horizontal movement and calibrated gyro-relative vertical movement.
- [x] Add smoothing, dead zone, sensitivity and axis inversion settings.
- [x] Add pen toggle, independent strokes, width options, eraser, undo and redo.
- [x] Add shape placement, trace challenge scoring and local vector save/reopen.
- [ ] Run the app in the repository emulator and capture representative synthetic screenshots.
- [ ] Validate permissions, sensor axes, long-use stability, Crown behavior and frame delivery on physical glasses.
- [ ] Verify Lens persistent storage and long drawing performance on device.
- [ ] Confirm menu navigation and destructive clear flow on device.

## Follow-up

- [ ] Improve saved drawing naming and add a clear, explicit delete action.
- [ ] Evaluate Lens API changes for companion transfer/export; do not claim export until a supported API is available.
- [ ] Revisit trace scoring with broader synthetic paths and physical use feedback.
