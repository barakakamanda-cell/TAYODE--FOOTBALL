# TAYODE FOOTBALL — GLB Motion Retarget Pipeline

## Integrated character asset

The repository now contains the Footballer skinned character and four selected KinemIQ animation clips in `TAYODE-FOOTBALL-MOCAP-ASSETS.zip`. The Android build workflow extracts the archive to `app/src/main/assets/mocap/` before validation and APK compilation.

### Footballer model
- File: `mocap/player.glb`
- Skeleton: 17 humanoid joints.
- Native clips: `Idle`, `Walk`, `Run`.
- Base mesh and rig source credit/licence: see `mocap/ATTRIBUTION.md`.

### Selected retargeted clips
- Sprint: `kinemiq/Run_sprint.glb`.
- Celebration: `kinemiq/Action_dance.glb`.
- Slide/Roll response: `kinemiq/Dodge_roll.glb`.
- Goalkeeper jump response: `kinemiq/Jump_in_the_air.glb`.

KinemIQ animation files contain a separate 66-node humanoid animation hierarchy. The runtime maps the matching torso, arm, hand, leg and foot bones onto the Footballer 17-joint rig through Three.js `SkeletonUtils.retargetClip`. The target rig is cloned for each player, each clone gets its own `AnimationMixer`, and the source model's shared geometry/textures are retained during match cleanup.

## Validation

The CI pipeline:
1. Requires the ZIP archive and extracts it into the Android assets folder.
2. Confirms each GLB file exists, is non-empty and begins with the binary glTF signature.
3. Verifies that the game registers shared geometry/textures before cloning skinned players.
4. Opens the game in Chromium with WebGL and waits for `window.__TAYODE_MOCAP_STATUS`.
5. Requires status `ready` and all four retargeted roles: `sprint`, `celebrate`, `slide`, `save`.
6. Builds and uploads the debug APK only after the browser test passes.

This test validates file integration and runtime loading/retargeting in the CI browser. It does not certify performance on a physical Android phone.

## Current limitations

KinemIQ clips are general-purpose game animations, not original athlete-recorded motion capture and not dedicated football passing, shooting, heading or goalkeeper-diving clips. Pass/shot currently use procedural kick movement, and the keeper clip is a jump response. Any future athlete capture must be performed with consent, cleaned/retargeted to the game rig, and distributed under a licence that permits TAYODE COMPANY's intended use.
