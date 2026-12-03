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
