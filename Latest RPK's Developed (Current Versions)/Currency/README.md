# Currency 0.1.0

**Aim:** Convert travel and shopping prices into a chosen home currency using Crown-started Lens speech transcription, deterministic local parsing and cached Frankfurter daily reference rates.

**Package:** `currency-0.1.0.rpk`

**Icon artwork:** [Currency icon](../../../screenshots/apps/currency-icon.svg). Lens currently supports built-in hosted-app icon names only; the RPK uses `reader` in the Lens app list.

**Preview:** [Currency home screen](../../../screenshots/apps/currency-home.png), captured in the local RPK emulator with synthetic rates. This does not validate Lens speech, permissions or physical glasses.

Reference rates are not continuously updated trading prices. Bank, card issuer and exchange bureau rates and fees may differ. Lens documentation does not specify whether its speech transcription requires a network connection; test the exact Lens build. See [Currency setup and limitations](../../../apps/currency/README.md).

**Validation:** 13 Currency logic and voice-parser tests and 10 emulator regression tests pass. These use synthetic transcripts, rates and settings; live Lens recognition and physical-glasses behavior remain unverified.
