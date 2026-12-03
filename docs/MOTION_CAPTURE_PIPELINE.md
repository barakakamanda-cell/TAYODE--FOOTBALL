# TAYODE FOOTBALL Motion Retarget Pipeline

Current game animation uses a procedural articulated rig. This commit adds the technical capture/retarget specification; it does not claim that recorded motion-capture clips are already bundled.

## Target interchange
Export cleaned animation from Blender or MotionBuilder as GLB/glTF. Required humanoid bone map: Hips, Spine, Chest, Neck, Head, Left/RightUpperArm, LowerArm, Hand, UpperLeg, LowerLeg and Foot. Use 30/60 fps, neutral T/A pose, root motion separated from in-place locomotion, and clips for idle, walk, jog, sprint, pass, shot, header, tackle, jump, land, celebration and goalkeeper dive.

## Capture workflow
1. Record consenting athletes in a controlled environment with multi-camera or inertial capture.
2. Solve skeleton, clean foot sliding and occlusion, remove root drift.
3. Retarget to the TAYODE humanoid rig in Blender.
4. Export GLB, inspect bone mapping and clip timing, then add to app/src/main/assets/mocap/.
5. Test on low-end Android and retain procedural fallback.

Only use motion data licensed for redistribution by TAYODE COMPANY. Do not use real-player likeness scans or commercial mocap libraries without written rights.


## GLB runtime integration (December 2026)

The game now vendors the Three.js r187 `GLTFLoader`, `SkeletonUtils`, and required geometry utilities under `app/src/main/assets/vendor/three/`. At match startup it looks for the offline asset `app/src/main/assets/mocap/player.glb`. The loader accepts only a skinned humanoid mesh with animation clips and at least one named idle/stand/rest/walk/run/jog locomotion clip. It clones the skinned scene per player, creates an independent `AnimationMixer`, and maps named clips to idle, walk, run, sprint, pass/shot, celebration, and goalkeeper-save states. Missing or invalid GLB files retain the existing procedural player rig.

Animation mixers are throttled to 30 Hz on devices reporting 3 GB RAM or less and 60 Hz otherwise. Renderer resolution continues to adapt to measured frame rate. This is a performance guard, not a physical-device FPS certification.

**Asset status:** the loader/runtime is committed, but `mocap/player.glb` has not yet been added. Therefore real athlete motion is not yet visible in the APK. Export a licensed football humanoid GLB with the required clips and commit it together with its per-clip attribution before describing the mocap feature as complete.
