# TAYODE FOOTBALL™ — BUILD 03.07.0 3D PRO

Android-first, offline-first 3D football prototype for TAYODE COMPANY.

## Platform target
- Android 9+ (API 28+)
- Android WebView with WebGL support
- Three.js r187 module and core bundled locally under `app/src/main/assets/vendor/three/`, with the upstream MIT license included
- No runtime CDN dependency for the 3D engine
- Landscape Android presentation
- Android SDK 35 / Java 17

## Included
- Three.js WebGL stadium and pitch scene
- Higher-detail procedural player models with head/face details, varied skin/hair, club kit patterns, visible squad numbers, articulated shoulders/elbows/hips/knees/ankles and run/kick/celebration animation
- Improved 3D crowd silhouettes and match presentation
- Player ground-contact shadows and safe GPU texture/material cleanup between matches
- Goalpost and crossbar collision, with goalkeeper save/dive reactions
- Touch joystick and pass, shoot, cross, sprint, tackle, player-switch and restart controls
- Three camera views
- Match HUD, team selection and three tactical formations
- Tanzania Premier League-inspired 16-club season-table foundation with local persistence
- Playable friendly, league and first Career Manager mode with local save, 30-match seasons, standings points, manager XP/levels, reputation and club budget
- Live FPS counter with adaptive render-resolution scaling when frame rate drops
- Integrated skinned Footballer GLB with Idle/Walk/Run clips, per-player AnimationMixer instances and team-colour kit variants; selected KinemIQ CC0 animations are retargeted to the 17-joint player skeleton for Sprint, Celebration, Slide and a goalkeeper jump/save reaction. Assets load locally from compressed files for offline play
- Android APK CI workflow

## Important development status
This is a playable 3D foundation/prototype, not a finished commercial Football League/eFootball competitor. The imported Footballer GLB is the primary skinned player model, with procedural animation retained as a safe fallback. KinemIQ game animations are retargeted to its skeleton at load time; these are generic game animations rather than athlete-recorded football motion capture. A true pass/shot animation set, advanced keeper dives, full referee logic, substitutions, tournament brackets, commentary, multiplayer and rigorous physical-device performance testing remain future engineering work. Basic goalkeeper save reactions and goal-frame collisions are included; advanced goalkeeper AI, full referee logic and Laws of the Game, substitutions, career progression, tournament brackets, commentary, multiplayer and rigorous physical-device performance testing remain future engineering work. Competition club lists and player rosters require official seasonal verification before public release.

## Automated checks
The GitHub Actions workflow runs a JavaScript syntax check and a game-contract smoke test. These validate local engine linkage, UI selector consistency, club count and key match-flow rules before compiling the Android APK. They do not replace running the APK on physical Android devices.

## Build
GitHub Actions workflow: `.github/workflows/build-apk.yml`
Build task: `gradle --no-daemon clean assembleDebug`
Artifact: `TAYODE-FOOTBALL-2027-DEBUG-APK`

Install the APK on a compatible Android device and test WebGL performance, touch controls, offline launch and saved league data before wider distribution.


## Optional player asset package
Upload `TAYODE-FOOTBALL-MOCAP-ASSETS.zip` to the repository root. The APK workflow unpacks the archive into Android assets before validation and compilation. Without the archive the build uses its procedural fallback; with the archive it loads the skinned Footballer GLB and the selected retargeted KinemIQ clips fully offline.
