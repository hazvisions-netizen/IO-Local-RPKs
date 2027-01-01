# GyroPaint 0.1.0

Experimental offline head-controlled drawing app for Lens io-local hosted RPKs.

Includes a 540 × 220 drawing canvas, heading-relative horizontal cursor, calibrated gyro-relative vertical cursor, configurable sensitivity/axis inversion, pen and eraser, three widths, line and five basic shapes, undo/redo, trace challenges with approximate scores, local save/reopen/delete, and confirmed clear/delete flows.

Validation: GyroPaint syntax and seven focused synthetic tests pass. The RPK archive contains `manifest.json` and `main.js` and requests only `iolocal.motion` and `iolocal.heading`. Emulator screenshot capture and physical-glasses/Lens validation remain outstanding. Sensor support and accuracy are unverified. This is a local development package and has not been published.
