# TAYODE FOOTBALL Motion Capture Assets

## Runtime contract

Place the approved, combined humanoid GLB at:

`app/src/main/assets/mocap/player.glb`

The game loads this file locally with the vendored Three.js r187 GLTFLoader. No network request is needed at runtime. If the file is absent or invalid, the game keeps its procedural player rig and remains playable offline.

## Required GLB contents

- One skinned humanoid mesh with a valid glTF skin / joint hierarchy.
- Named animation clips in the same GLB.
- At minimum: `Idle` (or Stand/Rest) and `Run` (or Jog/Walk).
- Recommended: `Walk`, `Run`, `Sprint`, `Pass`, `Shot` / `Kick`, `Celebrate`, and `Goalkeeper_Dive`.
- In-place locomotion clips; keep root motion out of walk/run cycles.
- Neutral upright pose, feet at ground level, character facing the expected forward axis.
- 30 fps is recommended for low-end Android. Keep the GLB compact and avoid Draco/Meshopt compression unless matching decoders are added.

## Capture and rights

Use athlete-recorded motion or an export whose individual clip licence permits use in a distributed commercial game. Keep source names, author, licence identifier, and required attribution in `ATTRIBUTION.md`. A dataset landing-page licence is not a substitute for checking each clip's licence.

KinemIQ's public library describes a 460-clip collection with a mixture of CC0 and CC BY sources; the 285 motion-capture clips require their applicable author attribution. Export the exact football clips and include the credits that accompany those clips. Do not copy the full library into this repository unless its redistribution terms explicitly permit it.

## Verification

The runtime checks for a skinned mesh and locomotion clip names before swapping out the procedural model. It uses AnimationMixer and SkeletonUtils cloning so every player gets an independent skeleton/action state. On devices reporting 3 GB RAM or less, mixer updates are capped at 30 Hz; higher-memory devices use a 60 Hz update cap. Renderer FPS scaling remains active independently.

A real GLB is not included in this repository yet. Do not mark motion capture as shipped until `player.glb` and its attribution file are committed and the Android build has been tested on a physical device.
