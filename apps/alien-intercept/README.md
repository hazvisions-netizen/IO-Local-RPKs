# Alien Intercept 0.1.1

Experimental local arcade game for io-local hosted RPKs. It requests only Lens's `iolocal.motion` permission and uses raw gyroscope samples to aim. Enable **Head movement** for this app in Lens. If permission is off or the glasses firmware cannot provide samples, the game shows an error.

Press Crown to start and to pause/resume. Turn Crown on the title screen to select Start, Recenter or Sensitivity; press Recenter to calibrate the current head pose. In play, the reticle is fixed at screen centre. Keep it on an alien for 400 ms to fire. Each alien that escapes costs one life. High score is saved in Lens storage. Version 0.1.1 reverses yaw and pitch mapping, raises default sensitivity and responsiveness, separates alien spawns, moves the top divider below the counters and removes the stationary menu bracket. Drawing remains capped at the documented 10 screens per second.

The local RPK emulator does not supply `iolocal.motion`, so it cannot test calibration or physical aiming. Hardware behavior, gyro axis mapping, frame rate and sensor responsiveness remain experimental and require Lens plus glasses checks. The upstream hosted-app guide currently lists motion as **Next build**, while the reported Lens release notes announce head movement switches; verify the installed Lens/firmware combination.
