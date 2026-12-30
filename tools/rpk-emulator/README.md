# IO-Local RPK Emulator

Use this local browser tool to inspect a hosted RPK before installing it in Lens. It provides a glasses display preview and an approximate iPhone setup form generated from the RPK manifest.

## Run it

From the repository root, start the server:

```powershell
node tools/rpk-emulator/server.mjs
```

Open `http://127.0.0.1:4173` in a browser on the same computer. To use a different port, pass it after the script name:

```powershell
node tools/rpk-emulator/server.mjs 4174
```

Then open `http://127.0.0.1:4174`.

## Load and use an RPK

1. Click **Load Home Control example**, or choose a compatible `.rpk` file with **Choose a local RPK file** and click **Load selected RPK**.
2. Review the app name, package ID, version and manifest-generated setup fields.
3. Change the preview settings if useful. Secret fields are fake, read-only values.
4. Click **Run with these preview settings**.
5. Use the Crown buttons or the keyboard arrows to move; use **Press**, Enter or Space to select. Click **Run / Restart** or **Stop app** as needed.
6. Click **Save PNG** to export the current glasses screen.

The emulator accepts ZIP-based RPKs with root-level `manifest.json` and `main.js`. Imported packages are inspected in memory; the emulator does not save the uploaded RPK.

## Security and limits

- The server binds to `127.0.0.1` only.
- App scripts run in a browser worker. Live network requests are blocked. Home Control receives synthetic Home Assistant replies; unsupported requests fail.
- Secret fields use fake values. Never enter a real token in this emulator.
- The iPhone setup form is an approximation of Lens's manifest-generated form.
- This does not emulate Lens permissions, GPS, sensors, microphone, Bluetooth, iOS behavior, or glasses firmware. It cannot prove real Home Assistant connectivity or device behavior.
- Confirm permissions, network access, and rendering in Lens and on the glasses before treating an app as working.

For Home Control-specific setup, see [the Home Control guide](../../apps/home-control/README.md).
