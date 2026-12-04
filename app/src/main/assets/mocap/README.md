# TAYODE FOOTBALL Motion Assets

## Integrated files
- `player.glb.gz.b64`: the uploaded Footballer GLB compressed for small offline delivery; its embedded metadata credits vinish.dev under CC BY 4.0.
- `kinemiq-clips.json.gz.b64`: selected KinemIQ / Quaternius Universal animation exports under CC0 1.0 (Sprint, Celebration, Dodge Roll/Slide, Jump in the Air).

The application decompresses these local assets and parses them with the bundled Three.js GLTFLoader. No runtime CDN is used.

## Retargeting
The Footballer model uses a 17-joint skeleton. KinemIQ animations use the Quaternius Universal skeleton; they are not directly interchangeable. The game maps the matching humanoid bones and uses the bundled SkeletonUtils retargetClip routine to convert selected clips onto the Footballer skeleton. A clip is added only when all mapped bones exist.

## Animation coverage
- Native Footballer clips: Idle, Walk, Run.
- Retargeted KinemIQ clips: Sprint, Celebration, Slide (Dodge Roll), Jump in the Air (keeper jump/save reaction).
- Pass and Shot still use the existing procedural kick response; a dedicated captured football kick set is not present in the supplied ZIP.

## Rights and attribution
See `ATTRIBUTION.md`. KinemIQ's supplied package states CC0 1.0 for the included mannequin and animations. The Footballer model's own embedded glTF metadata states CC BY 4.0 and identifies vinish.dev as its author/source.

## Device performance
Animations are throttled to 30 Hz on devices reporting 3 GB RAM or less and 60 Hz otherwise. This setting is a software cap, not a measured FPS guarantee; test the APK on physical Android devices before wider distribution.
