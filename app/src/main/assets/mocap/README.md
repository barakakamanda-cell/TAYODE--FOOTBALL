# TAYODE FOOTBALL Motion Assets

## Asset installation
Upload `TAYODE-FOOTBALL-MOCAP-ASSETS.zip` to the GitHub repository root. The Android build workflow unpacks its `mocap/` folder into `app/src/main/assets/mocap/`.

The repository contains a disabled `asset-manifest.json` fallback so browser tests and APK builds work even before the archive is uploaded. The supplied archive overwrites it with `enabled: true`.

## Integrated files
- `player.glb`: uploaded Footballer model; 17-joint humanoid skin; native Idle, Walk and Run animations.
- `kinemiq/Run_sprint.glb`: Sprint clip.
- `kinemiq/Action_dance.glb`: Celebration clip.
- `kinemiq/Dodge_roll.glb`: Slide/roll reaction.
- `kinemiq/Jump_in_the_air.glb`: generic keeper jump/save reaction.

The KinemIQ clips use a different Quaternius Universal skeleton than the Footballer player. The game uses the bundled Three.js `SkeletonUtils.retargetClip` routine and a 17-bone name map to convert the selected clips to the Footballer skeleton at runtime.

## Animation coverage and limits
Native: Idle, Walk, Run.
Retargeted: Sprint, Celebration, Slide/Roll, Keeper Jump/Save reaction.
Pass and Shot continue to use the existing procedural kick response because the uploaded package does not contain dedicated football-pass or football-shot animation clips. The keeper reaction is a generic jump, not a specialist keeper dive.

## Rights and attribution
See `ATTRIBUTION.md`. The supplied Footballer GLB embeds author/source and CC BY 4.0 metadata. KinemIQ selected clips are supplied as CC0 1.0 assets in the uploaded package.

## Offline and performance
All runtime models and animation clips are loaded from local Android assets; no external network connection is required during gameplay. Animation mixer updates are capped at 30 Hz for devices reporting 3 GB RAM or less and 60 Hz otherwise. This is a software cap, not a measured FPS guarantee. Validate on physical Android devices.

CI is triggered on pushes to `main` and `feature/**` branches and on pull requests targeting `main`.
