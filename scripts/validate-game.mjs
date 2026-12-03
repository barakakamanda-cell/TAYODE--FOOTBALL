import fs from 'node:fs';
import assert from 'node:assert/strict';

const root = process.cwd();
const html = fs.readFileSync(root + '/app/src/main/assets/index.html', 'utf8');
const js = fs.readFileSync(root + '/app/src/main/assets/game-3d.js', 'utf8');
const three = fs.statSync(root + '/app/src/main/assets/vendor/three/three.module.js');
const threeCore = fs.statSync(root + '/app/src/main/assets/vendor/three/three.core.js');
const threeModuleText = fs.readFileSync(root + '/app/src/main/assets/vendor/three/three.module.js', 'utf8');

assert.match(html, /<canvas id="gameCanvas"/, '3D canvas is present');
assert.match(html, /<script type="module" src="\.\/game-3d\.js"><\/script>/, 'local game module is linked');
assert.match(js, /from '\.\/vendor\/three\/three\.module\.js'/, 'Three.js is imported locally');
assert.ok(three.size > 500000, 'local Three.js module is present and non-empty');
assert.ok(threeCore.size > 1000000, 'local Three.js core module is present and non-empty');
assert.match(threeModuleText, /from '\.\/three\.core\.js'/, 'Three.js core dependency is linked locally');
assert.ok(fs.existsSync(root + '/app/src/main/assets/vendor/three/LICENSE'), 'Three.js MIT license is bundled');
assert.match(js, /new THREE\.WebGLRenderer/, 'WebGL renderer is initialised');
assert.match(js, /new THREE\.CylinderGeometry\(\.225,\.275,\.62,10,1,false\)/, 'player torso uses a shaped 3D jersey mesh');
assert.match(js, /shared\.upperLeg/, 'player model includes upper-leg anatomy');
assert.match(js, /shared\.lowerArm/, 'player model includes forearm anatomy');
assert.match(js, /function addPlayerNumber/, 'player shirt number detail is generated');
assert.match(js, /function disposePlayerModel/, 'player model resources are disposed between matches');
assert.match(js, /const materials=new Set\(\),textures=new Set\(\),geometries=new Set\(\)/, 'player model materials and textures are disposed without duplicate releases');
assert.match(js, /const groundShadow=new THREE\.Mesh/, 'players have ground contact shadows');
assert.match(js, /const hairStyle=index%4/, 'player hairstyles vary by squad number');
assert.match(js, /const glove=isKeeper\?trim:skin/, 'goalkeepers have distinct gloves');
assert.match(js, /function animatePlayer/, 'player animation rig is present');
assert.match(js, /p\.kickTimer/, 'player kick animation is triggered');
assert.match(js, /crowdHeads=new THREE\.InstancedMesh/, 'stadium crowd has human-like head silhouettes');
assert.match(js, /function collideGoalFrame/, 'goal frame collisions are simulated');
assert.match(js, /new THREE\.LineSegments\(netGeo,netMat\)/, 'goal net has 3D line geometry');
assert.match(js, /goldenAngle=Math\.PI/, 'football surface has distributed panel geometry');
assert.match(js, /keeper\.saveTimer=\.62/, 'goalkeeper save triggers a diving animation');

const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
const selectors = [...js.matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]);
const missing = [...new Set(selectors)].filter(id => !htmlIds.has(id));
assert.deepEqual(missing, [], 'all game UI id selectors must exist in index.html');

const clubCount = (js.match(/\{name:'[^']+'/g) || []).length;
assert.equal(clubCount, 16, 'the local league contains sixteen clubs');
assert.match(js, /p\.root\.position\.z\+j\.y\*speed\*dt/, 'joystick forward axis matches attack direction');
assert.match(js, /restartBall\('goal',1-attackingTeam/, 'goal kicks go to defending team after attacking last touch');
assert.match(js, /restartBall\('corner',attackingTeam/, 'corners go to attacking team after defending last touch');
assert.match(js, /state\.restartDelay-=dt/, 'AI restarts are taken automatically');
assert.match(js, /HALF_L-p\.root\.position\.z/, 'away AI shoots toward the correct goal');
assert.match(js, /team===0\?HALF_L-1\.35:-HALF_L\+1\.35/, 'goalkeepers defend their own goal');
assert.match(js, /const isOfficial=side===2/, 'referee kit is separated from club index so Simba SC keeps its kit');
assert.match(js, /function completeCareerMatch/, 'career mode records completed matches and progression');
assert.match(js, /function updatePerformance/, 'live FPS monitor and adaptive quality are enabled');
assert.match(js, /state.mode==='career'&&!state.resultSaved/, 'career results are saved at full time');
assert.match(html, /id="careerSummary"/, 'career manager dashboard is present');
assert.match(html, /id="fpsValue"/, 'FPS overlay is present');

console.log('TAYODE FOOTBALL smoke checks passed: offline 3D bundle, UI wiring, 16 clubs, controls, restarts, AI and goalkeepers.');
