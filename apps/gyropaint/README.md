# GyroPaint

GyroPaint is an experimental offline drawing toy for io-local hosted RPKs in Lens. It draws with calibrated head movement on the 540 × 220 glasses display. It is not a native RayNeo RApp.

## Controls

- In the menu, Crown turn browses and Crown press opens the selected item.
- In a canvas, head rotation moves the cursor. Crown press toggles pen up/down. The pen starts up whenever a menu closes.
- Crown turn opens the tools. Browse with Crown turn and press to select. **Back** returns to the main menu.
- Recenter asks you to look in a comfortable neutral direction, then press Crown.
- Shape mode: select Shape from tools, press to set the first corner, move to resize, and press to place. Crown turn cycles circle, rectangle, triangle, line and star.
- Trace Challenge: trace the displayed target with the pen, then press again to finish and see an approximate score. Crown turn selects a challenge.
- Choose **Save drawing** in Tools to store the current canvas locally. Set an optional default name in Lens setup; otherwise GyroPaint uses a dated name. **Saved Drawings** reopens a drawing. **Rename saved** in Tools applies the name currently configured in Lens setup to a selected saved drawing. **Delete saved** in Tools opens the drawing list and asks for confirmation before deletion.

## Sensors and settings

Enable **Head movement** and **Heading** for GyroPaint in Lens. Head movement is used for vertical cursor movement; the absolute heading sensor is used for horizontal movement to avoid continuous yaw integration drift. Look ahead and use Recenter Cursor to set your neutral direction. Overall cursor speed, separate axis sensitivity, gyro smoothing, dead zone and axis inversion are available in the Lens setup form. The app reads no location, audio, network or companion-app data.

Lens build identifiers in upstream documentation and release notes have differed: the hosted guide build matrix labels motion and heading as **Next build**, while reported Lens release notes describe opt-in sensor switches. Verify the installed Lens version and permission prompts. Sensor availability, axis direction, accuracy, comfort, update rate and physical rendering are not verified by the emulator or synthetic tests.

## Storage and limits

Drawings use independent point-list strokes with brush width and tool metadata and are stored through `iolocal.storage` on the phone. Storage stays local to Lens and is limited by Lens's per-app storage quota. RPK hosted apps have no documented arbitrary file export or companion messaging interface, so GyroPaint does not claim SVG/PNG export or phone-side sharing. There is no internet dependency. Spatial Canvas is orientation-relative, not room-scale positional tracking.

The display is monochrome green. Three brush widths use supported line widths 2, 4 and 6 with a sparse line pattern. The eraser removes nearby vector points and splits affected strokes. Trace scores are approximate point-distance comparisons, not a precise assessment.

## Development checks

```powershell
node --check apps/gyropaint/main.js
node --test apps/gyropaint/gyropaint.test.mjs
node tools/pack-rpk.mjs apps/gyropaint "Latest RPK's Developed (Current Versions)/GyroPaint/gyropaint-0.1.0.rpk"
```

Use only synthetic emulator inputs. Emulator output confirms layout and Crown/menu behavior only; it does not emulate Lens sensor permissions or physical glasses.
