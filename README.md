# TAYODE FOOTBALL™ — BUILD 03.07.0 3D PRO

Android-first, offline-first 3D football game prototype for TAYODE COMPANY.

## Platform
- Android 9+ (API 28+), landscape presentation.
- Android WebView with WebGL2 support.
- Three.js r187, GLTFLoader and SkeletonUtils are bundled locally; no CDN dependency is needed for the 3D engine.
- Java 17 and Android SDK 35.

## Implemented game foundation
- 3D stadium, pitch, goalposts, crossbar, net and crowd.
- 22 on-pitch players (11 vs 11), plus referee/assistant officials.
- Football controls: joystick, pass, shot, cross, sprint, tackle, player switching and restart.
- Ball movement, goal-frame collision, corner/goal-kick restart flow and a basic offside check.
- Three camera views, zoom, match HUD, pause/resume, FPS monitor and adaptive render quality.
- Friendly and league match flows, 16-club local table, three formations and local save data.
- First Career Manager layer with a local save, season matches, standings, manager XP/levels, reputation and club budget.
- Procedural player rig remains available as a fallback.

## Integrated skinned player and animation assets
The committed root archive `TAYODE-FOOTBALL-MOCAP-ASSETS.zip` is now installed by the Android GitHub Actions workflow into the app's offline assets. It contains:
- `mocap/player.glb`: skinned Footballer character, 17 humanoid joints, native Idle, Walk and Run clips.
- KinemIQ CC0 clips retargeted to the Footballer rig for Sprint, Celebration, Slide/Roll and a goalkeeper jump reaction.
- Asset manifest, attribution and usage notes.

Each player receives a cloned skinned model and an independent `AnimationMixer`. Shared source geometry and textures are registered so the match reset/disposal logic does not release resources still used by other players. The browser smoke test requires all four retargeted roles to report ready before an APK can be built.

**Animation scope:** the KinemIQ package supplies general-purpose game motions, not athlete-recorded football motion capture. Pass and shot still use the game's procedural kick response; the goalkeeper clip is a jump reaction, not a dedicated diving-save capture.

## Build and verification
Workflow: `.github/workflows/build-apk.yml`

The workflow requires the ZIP package, validates the five GLB files, runs JavaScript and browser gameplay tests (including the four retargeted roles), builds the Android debug APK and uploads it as `TAYODE-FOOTBALL-2027-DEBUG-APK`.

## Development status
This is a playable 3D prototype / foundation, not yet a finished commercial Football League or eFootball-level release. Online multiplayer, dedicated football-specific pass/shot/header/tackle and goalkeeper-dive motion capture, complete referee/Laws-of-the-Game logic, tournament brackets, full commentary/audio, verified official seasonal squads, and physical-device performance certification remain unfinished. The FPS overlay and adaptive rendering are not a guarantee of 30 FPS on every Android device. Test APK installation, offline launch, touch input, save data and performance on target phones before public distribution.

## Asset credits
The Footballer base model is credited in `app/src/main/assets/mocap/ATTRIBUTION.md` under CC BY 4.0. The selected KinemIQ clips are documented there as CC0. Three.js licensing is included under `app/src/main/assets/vendor/three/LICENSE`.
