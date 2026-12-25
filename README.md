# Subflight

A browser instrument for live half-time bass, made for an FPV transmitter in USB joystick mode, a standard gamepad, two thumbs, or a keyboard. A single AudioWorklet synthesizes the percussion, bass and effects. All assets are local.

## First drop

Start at a comfortable listening volume. Press **Space** to arm the beat, or drag either scope to play. Push energy up for more sub. Sweep horizontally on the right to divide the beat, then push up through resonant wobble, vowels and FM. Hold **3** to build, then let go to hit the drop. A two-bar build drops automatically.

| Control | Keys | Standard gamepad |
| --- | --- | --- |
| Start or stop | Space | Start |
| Pitch and bend | A / D | Left stick X and Y |
| Bass energy | W / S | Right trigger |
| Rate and filth | Arrows | Right stick X and Y |
| Stutter, tape stop, riser | Hold 1, 2, 3 | A, B, Y |
| Impact, laser, vox | 4, 5, 6 | X, left trigger, left stick click |
| Bass voice | Bass voice menu | Bumpers |
| Groove, kit, scale | Corresponding menus | D-pad left/right, up, down |
| Tempo | Tap T or drag the BPM readout | Assign a channel |
| Scale lock and rate sync | Panel switches | Back and right stick click |

Use touch or a mouse to set either scope directly. Positions hold on release. Drag or scroll the two dials, hold Shift for finer adjustments, or double-click to reset. The sun button reduces motion and brightness. Press Escape to close the guide or controller drawer.

## Radio setup

Connect in USB joystick mode. Move a stick or press a button to expose the device to the browser, then click the instrument once for audio. The default unstandardized joystick order is AETR. Aileron sets wobble, elevator sets filth, throttle holds energy and rudder sets pitch. Extra channels are assigned to switches and effects. Switch positions are read on movement to avoid starting a beat on connection.

1. Open **Controller**. Choose the input and mode if the browser reported the wrong layout. Standard gamepads use the browser's standard mapping.
2. Choose a role, press **Wiggle to bind**, then move the intended control. Occupied inputs swap. The channel menu also supports explicit assignments and unbinding.
3. Sweep both limits and use **Use range**. Hold at neutral and click **Set center** if needed. Trim deadzone, expo and invert per assignment. Select **Position** for a latching switch, **Press** for cycling or toggling, and **Hold** for momentary effects. Mappings are stored in this browser by device identifier and channel counts.
4. In browsers with WebHID, **Connect HID** optionally reads a joystick, gamepad or multi-axis collection directly if the Gamepad API omits channels. Select the device in the browser chooser. The reader handles absolute variable fields and packed buttons in input reports. Proprietary serial protocols, vendor-defined interfaces and keyboard-mode radios require joystick firmware or a compatible adapter.

## Development

Use Node 24 and npm. Serve over localhost or HTTPS for Web Audio and device APIs.

```sh
npm ci
npm run dev
npm test
npx playwright install chromium
npm run test:browser
```

The browser tests build the project, run a local preview, and exercise the live worklet, dual touch, keyboard, and simulated controllers. The Node tests render the same DSP offline at 44.1 and 48 kHz and exercise report decoding and mapping. No audio or input data is uploaded.

## Static build

```sh
npm run build
npm run preview
```

Publish the contents of `dist/`. Asset links are relative by default. For a fixed mount point, use `APP_BASE=/tools/subflight/ npm run build`. An embedding iframe should allow gamepad, autoplay, fullscreen and, for direct joystick access, hid. Playback requires user activation.

The display uses locally bundled Orbitron, Space Grotesk and IBM Plex Mono fonts from Fontsource with Lucide control icons. The audio is generated in real time without sample packs.
