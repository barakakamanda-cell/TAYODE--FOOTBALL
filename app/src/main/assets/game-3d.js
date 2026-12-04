import * as THREE from './vendor/three/three.module.js';
import { GLTFLoader } from './vendor/three/loaders/GLTFLoader.js';
import { clone as cloneSkinnedModel, retargetClip } from './vendor/three/utils/SkeletonUtils.js';

'use strict';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const FIELD_W = 68;
const FIELD_L = 105;
const HALF_W = FIELD_W / 2;
const HALF_L = FIELD_L / 2;
const GOAL_W = 7.32;
const GOAL_H = 2.44;

const teams = [
  {name:'TAYODE FC', short:'TAY', color:0x102e66, trim:0xf4c542, keeper:0xf0b323},
  {name:'Young Africans', short:'YANGA', color:0x087b45, trim:0xf1d52c, keeper:0x2584dc},
  {name:'Simba SC', short:'SIMBA', color:0xd32332, trim:0xffffff, keeper:0x6a48a6},
  {name:'Azam FC', short:'AZAM', color:0x0878c9, trim:0xffffff, keeper:0xe9a51c},
  {name:'Singida Black Stars', short:'SINGIDA', color:0x151515, trim:0xffffff, keeper:0xedb52e},
  {name:'Coastal Union', short:'COASTAL', color:0x078b78, trim:0xffffff, keeper:0xb83f70},
  {name:'Dodoma Jiji', short:'DODOMA', color:0x9c202a, trim:0xffffff, keeper:0x2584dc},
  {name:'JKT Tanzania', short:'JKT', color:0x174c9c, trim:0xe6bf43, keeper:0x258c51},
  {name:'KMC FC', short:'KMC', color:0x182b48, trim:0xe9e9e9, keeper:0xb83f70},
  {name:'Namungo FC', short:'NAMUNGO', color:0xf17b21, trim:0x151515, keeper:0x2584dc},
  {name:'Mashujaa FC', short:'MASHUJAA', color:0x1e6e44, trim:0xffffff, keeper:0xb83f70},
  {name:'Tabora United', short:'TABORA', color:0x642b87, trim:0xffffff, keeper:0xe5b42c},
  {name:'Tanzania Prisons', short:'PRISONS', color:0x1e4d32, trim:0xf4c542, keeper:0xb83f70},
  {name:'Kagera Sugar', short:'KAGERA', color:0xe3bb25, trim:0x173b6d, keeper:0x2584dc},
  {name:'Fountain Gate', short:'FOUNTAIN', color:0xc52c33, trim:0xf4c542, keeper:0x2584dc},
  {name:'Mtibwa Sugar', short:'MTIBWA', color:0x1d632e, trim:0xf1d52c, keeper:0xb83f70}
];

const formations = {
  '4-4-2': [[0,47],[-23,29],[-8,31],[8,31],[23,29],[-23,7],[-8,8],[8,8],[23,7],[-10,-13],[10,-13]],
  '4-3-3': [[0,47],[-23,29],[-8,31],[8,31],[23,29],[-17,8],[0,3],[17,8],[-22,-17],[0,-20],[22,-17]],
  '3-5-2': [[0,47],[-17,30],[0,32],[17,30],[-27,8],[-13,3],[0,8],[13,3],[27,8],[-10,-14],[10,-14]]
};

let mocapTemplate = null;
let mocapLoadStarted = false;
let mocapLoadFailed = false;
window.__TAYODE_MOCAP_STATUS = { state: 'not-started', nativeClips: [], retargetedRoles: [], failedRoles: [], error: null };
const mocapSharedGeometries = new Set();
const mocapSharedTextures = new Set();

function rememberSharedMocapAssets(gltf) {
  if (!gltf?.scene) return;
  const rememberTexture = value => {
    if (value?.isTexture) {
      mocapSharedTextures.add(value);
      return;
    }
    if (Array.isArray(value)) value.forEach(rememberTexture);
  };
  gltf.scene.traverse(object => {
    if (object.geometry) mocapSharedGeometries.add(object.geometry);
    const materials = Array.isArray(object.material)
      ? object.material
      : object.material ? [object.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) rememberTexture(value);
      if (material.uniforms) {
        for (const uniform of Object.values(material.uniforms)) rememberTexture(uniform?.value);
      }
    }
  });
}
const KINEMIQ_BONE_MAP = {
  Hips:'pelvis', Spine:'spine_01', Chest:'spine_03', Neck:'neck_01', Head:'Head',
  UpperArm_L:'upperarm_l', LowerArm_L:'lowerarm_l', Hand_L:'hand_l',
  UpperArm_R:'upperarm_r', LowerArm_R:'lowerarm_r', Hand_R:'hand_r',
  UpperLeg_L:'thigh_l', LowerLeg_L:'calf_l', Foot_L:'foot_l',
  UpperLeg_R:'thigh_r', LowerLeg_R:'calf_r', Foot_R:'foot_r'
};

const state = {
  mode:'friendly', homeTeam:0, awayTeam:1, formation:'4-4-2',
  playing:false, paused:false, ended:false, halftime:false,
  score:[0,0], seconds:0, active:9, owner:9, lastTouch:0,
  ball:null, players:[], officials:[], joystick:{x:0,y:0},
  sprint:false, cameraMode:0, zoom:1, clockUi:0, aiTimer:0,
  restart:null, restartTeam:0, restartDelay:0, noOffsideNextPass:false, leagueRound:0, cupStage:0,
  audio:false, quality:'auto', language:'sw', renderer:null,
  scene:null, camera:null, clock:0, lastFrame:0, raf:0,
  objects:[], table:null, resultSaved:false
};

function storageRead(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch (_) { return fallback; }
}
function storageWrite(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}
function freshTable() {
  return teams.map((t, i) => ({id:i, name:t.name, p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0}));
}
function getTable() {
  const saved = storageRead('tayode-football-league-2027', null);
  if (!Array.isArray(saved) || saved.length !== teams.length) return freshTable();
  return saved;
}
state.table = getTable();
function freshCareer() { return {version:1,club:0,season:2027,played:0,wins:0,draws:0,losses:0,goalsFor:0,goalsAgainst:0,points:0,xp:0,reputation:50,budget:25000000,managerLevel:1,lastResult:'Bado hujacheza mechi ya ligi',history:[]}; }
function getCareer() { const saved=storageRead('tayode-football-career-v1',null); return saved&&saved.version===1?{...freshCareer(),...saved}:freshCareer(); }
state.career=getCareer();
function saveCareer(){storageWrite('tayode-football-career-v1',state.career);}
function careerOpponent(){const pair=fixturesForRound(state.career.played%30).find(p=>p.includes(state.career.club));return pair?(pair[0]===state.career.club?pair[1]:pair[0]):(state.career.club+1)%teams.length;}
function renderCareer(){const c=state.career;$('careerSummary').innerHTML='<b>'+teams[c.club].name+'</b> · Msimu '+c.season+'<br>Mechi '+c.played+'/30 · Pointi '+c.points+' · XP '+c.xp+'<br>Ushindi '+c.wins+' · Sare '+c.draws+' · Vipigo '+c.losses+'<br>Bajeti TSh '+c.budget.toLocaleString('en-US')+' · Sifa '+c.reputation+'/100<br><small>'+c.lastResult+'</small>';$('careerClub').value=String(c.club);}
function completeCareerMatch(){const c=state.career,h=state.score[0],a=state.score[1],home=state.homeTeam===c.club,gf=home?h:a,ga=home?a:h;c.played++;c.goalsFor+=gf;c.goalsAgainst+=ga;let xp=45+gf*12;if(gf>ga){c.wins++;c.points+=3;c.reputation=Math.min(100,c.reputation+2);c.budget+=1800000;xp+=55;c.lastResult='Ushindi '+gf+'-'+ga;}else if(gf===ga){c.draws++;c.points++;c.budget+=650000;xp+=25;c.lastResult='Sare '+gf+'-'+ga;}else{c.losses++;c.reputation=Math.max(0,c.reputation-2);c.budget=Math.max(0,c.budget-350000);c.lastResult='Kipigo '+gf+'-'+ga;}c.xp+=xp;c.managerLevel=1+Math.floor(c.xp/500);c.history.unshift({opponent:teams[state.awayTeam===c.club?state.homeTeam:state.awayTeam].name,score:gf+'-'+ga,result:gf>ga?'W':gf===ga?'D':'L',season:c.season});c.history=c.history.slice(0,10);if(c.played>=30){c.season++;c.played=0;c.points=0;c.wins=0;c.draws=0;c.losses=0;c.goalsFor=0;c.goalsAgainst=0;c.history.unshift({opponent:'MSIMU MPYA',score:String(c.season),result:'SEASON',season:c.season});}saveCareer();renderCareer();}


function fixturesForRound(round) {
  const base = teams.map((_, i) => i);
  const rounds = [];
  for (let r=0; r<15; r++) {
    const pairings = [];
    for (let i=0; i<8; i++) {
      let a = base[i], b = base[15-i];
      if ((r+i)%2) { const t=a; a=b; b=t; }
      pairings.push([a,b]);
    }
    rounds.push(pairings);
    const fixed = base[0];
    const rest = base.slice(1);
    rest.unshift(rest.pop());
    base.splice(0, base.length, fixed, ...rest);
  }
  if (round < 15) return rounds[round];
  return rounds[round-15].map(pair => [pair[1], pair[0]]);
}

function sortedTable() {
  return state.table.slice().sort((a,b) => b.pts-a.pts || (b.gf-b.ga)-(a.gf-a.ga) || b.gf-a.gf || a.name.localeCompare(b.name));
}
function updateTable(home, away, hg, ag) {
  const h=state.table[home], a=state.table[away];
  h.p++; a.p++; h.gf+=hg; h.ga+=ag; a.gf+=ag; a.ga+=hg;
  if (hg>ag) { h.w++;h.pts+=3;a.l++; }
  else if (ag>hg) { a.w++;a.pts+=3;h.l++; }
  else { h.d++;a.d++;h.pts++;a.pts++; }
  storageWrite('tayode-football-league-2027', state.table);
}
function simulateOtherLeagueGames(home, away) {
  const pairs=fixturesForRound(state.leagueRound);
  for (const pair of pairs) {
    if (pair[0]===home && pair[1]===away) continue;
    if (pair[0]===away && pair[1]===home) continue;
    const hg=Math.floor(Math.random()*4), ag=Math.floor(Math.random()*4);
    updateTable(pair[0],pair[1],hg,ag);
  }
}

function showToast(message, duration=2200) {
  const el=$('toast');
  el.textContent=message;
  el.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer=setTimeout(()=>el.classList.remove('show'),duration);
}
function showMenu() {
  state.playing=false; state.paused=false; state.ended=false;
  $('menu').classList.remove('hidden');
  $('matchHud').classList.add('hidden');
  $('controls').classList.add('hidden');
  $('pausePanel').classList.add('hidden');
  $('leaguePanel').classList.add('hidden');
}
function setMode(mode) {
  if(mode==='cup'){showToast('MFUMO WA KOMBE BADO UNAENDELEZWA',2200);return;}
  state.mode=mode;
  if(mode==='career'){renderCareer();$('homeTeam').value=String(state.career.club);$('awayTeam').value=String(careerOpponent());}
  else if(mode==='friendly'){$('homeTeam').value='0';$('awayTeam').value='1';}

  document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('selected',b.dataset.mode===mode));
  const names={friendly:'MECHI YA KIRAFIKI',league:'LIGI KUU TANZANIA',cup:'KOMBE LA TAYODE',career:'KAZI YA KOCHA'};
  $('modeCaption').textContent=names[mode] || names.friendly;
  $('opponentField').classList.toggle('hidden',mode==='league'||mode==='career');
  $('careerSummary').classList.toggle('hidden',mode!=='career');$('careerClubField').classList.toggle('hidden',mode!=='career');
  if(mode==='league')$('opponentHint').textContent='Mpinzani atachaguliwa na ratiba ya ligi.';else if(mode==='career')$('opponentHint').textContent='Simamia klabu, cheza mechi 30 za msimu na panda kiwango cha kocha.';else $('opponentHint').textContent='Chagua timu utakayokutana nayo.';
}
function populateTeams() {
  $('homeTeam').innerHTML=teams.map((t,i)=>'<option value="'+i+'">'+t.name+'</option>').join('');
  $('awayTeam').innerHTML=teams.map((t,i)=>'<option value="'+i+'">'+t.name+'</option>').join('');
  $('homeTeam').value='0'; $('awayTeam').value='1';
  $('careerClub').innerHTML=teams.map((t,i)=>'<option value="'+i+'">'+t.name+'</option>').join('');
}
function renderTable() {
  const order=sortedTable();
  $('leagueRows').innerHTML=order.map((r,i)=>{
    const gd=r.gf-r.ga;
    return '<tr><td class="position">'+(i+1)+'</td><td>'+r.name+'</td><td>'+r.p+'</td><td>'+r.w+'</td><td>'+r.d+'</td><td>'+r.l+'</td><td>'+(gd>0?'+':'')+gd+'</td><td class="points">'+r.pts+'</td></tr>';
  }).join('');
  $('leagueRoundLabel').textContent='MSIMU 2026/27 · RAUNDI '+(state.leagueRound+1)+'/30';
}
function openLeague() {
  renderTable();
  $('leaguePanel').classList.remove('hidden');
  $('menu').classList.add('hidden');
}
function closeLeague() {
  $('leaguePanel').classList.add('hidden');
  $('menu').classList.remove('hidden');
}

function makeMat(color, rough=0.78, metal=0) {
  return new THREE.MeshStandardMaterial({color, roughness:rough, metalness:metal});
}
function addBox(parent, x,y,z, sx,sy,sz, mat) {
  const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);
  m.position.set(x,y,z); parent.add(m); return m;
}
function addLine(parent, x1,z1,x2,z2, material, y=0.055) {
  const geo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x1,y,z1),new THREE.Vector3(x2,y,z2)]);
  const line=new THREE.Line(geo,material); parent.add(line); return line;
}
function addCircleLine(parent, radius, material, x=0,z=0) {
  const points=[];
  for(let i=0;i<=96;i++){const a=i/96*TAU;points.push(new THREE.Vector3(x+Math.cos(a)*radius,0.06,z+Math.sin(a)*radius));}
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),material);
  parent.add(line); return line;
}
function makeGrassTexture() {
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=1024;
  const c=canvas.getContext('2d');
  for(let i=0;i<16;i++){
    c.fillStyle=i%2?'#187a3c':'#1c8643';
    c.fillRect(0,i*64,512,64);
  }
  for(let i=0;i<2800;i++){
    c.fillStyle=Math.random()>.5?'#ffffff0a':'#001a0909';
    c.fillRect(Math.random()*512,Math.random()*1024,1+Math.random()*2,4+Math.random()*8);
  }
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
function buildStands(scene) {
  const concrete=makeMat(0x273342), dark=makeMat(0x172637), rail=makeMat(0xb4c4d2,0.4,0.5);
  const seatColors=[0x12386a,0xe5b52a,0xd4dce4,0x1d7449,0x983044];
  addBox(scene,0,-1.7,-63,100,2.2,18,concrete);
  addBox(scene,0,-1.7,63,100,2.2,18,concrete);
  addBox(scene,-43, -1.7,0,18,2.2,110,concrete);
  addBox(scene,43, -1.7,0,18,2.2,110,concrete);
  for(let side of [-1,1]){
    for(let row=0;row<8;row++){
      const h=1.15+row*.88, x=side*(35.5+row*.92);
      addBox(scene,x,h-1,0,1.9,1.15,112,dark);
      addBox(scene,x,h,-56,2,0.12,0.3,rail);
      addBox(scene,x,h,56,2,0.12,0.3,rail);
    }
  }
  for(let end of [-1,1]){
    for(let row=0;row<6;row++){
      addBox(scene,0,1+row*.82,end*(58+row*.95),94,1.05,1.8,dark);
    }
  }
  const crowdCount=(navigator.deviceMemory||4)<=3?440:780;
  const bodyGeo=new THREE.CapsuleGeometry(.105,.22,2,5);
  const headGeo=new THREE.SphereGeometry(.085,6,5);
  const bodyMat=new THREE.MeshStandardMaterial({roughness:.92});
  const headMat=new THREE.MeshStandardMaterial({roughness:.96});
  const crowdBodies=new THREE.InstancedMesh(bodyGeo,bodyMat,crowdCount);
  const crowdHeads=new THREE.InstancedMesh(headGeo,headMat,crowdCount);
  const dummy=new THREE.Object3D();
  const skinTones=[0x6a3d27,0x845638,0x9b6946,0x4b2d20,0xb47c55];
  for(let i=0;i<crowdCount;i++){
    const side=i%4,a=Math.random(),tier=Math.floor(Math.random()*7);
    if(side<2){
      dummy.position.set((side===0?-1:1)*(37+Math.random()*5),2+tier*.78,(a-.5)*105);
    }else{
      dummy.position.set((a-.5)*88,2+tier*.78,(side===2?-1:1)*(58+Math.random()*5));
    }
    dummy.rotation.set(0,(Math.random()-.5)*.25,0);
    dummy.scale.set(.8+Math.random()*.35,.8+Math.random()*.35,.8);
    dummy.updateMatrix();crowdBodies.setMatrixAt(i,dummy.matrix);
    crowdBodies.setColorAt(i,new THREE.Color(seatColors[Math.floor(Math.random()*seatColors.length)]));
    dummy.position.y+=.31;dummy.scale.set(.82,.82,.82);dummy.updateMatrix();
    crowdHeads.setMatrixAt(i,dummy.matrix);
    crowdHeads.setColorAt(i,new THREE.Color(skinTones[Math.floor(Math.random()*skinTones.length)]));
  }
  crowdBodies.instanceMatrix.needsUpdate=true;crowdHeads.instanceMatrix.needsUpdate=true;
  scene.add(crowdBodies,crowdHeads);
  addBox(scene,0,0.15,-56.7,98,.35,.55,makeMat(0xf4c542,.55));
  addBox(scene,0,0.15,56.7,98,.35,.55,makeMat(0xf4c542,.55));
  addBox(scene,-35.1,.15,0,.5,.35,102,makeMat(0xf4c542,.55));
  addBox(scene,35.1,.15,0,.5,.35,102,makeMat(0xf4c542,.55));
  for(let x of [-43,43])for(let z of [-57,57]){
    addBox(scene,x,17,z,.9,34,.9,makeMat(0x536273,.45,.65));
    addBox(scene,x,34,z,8,.35,3,makeMat(0xe4efff,.25,.25));
    const lamp=new THREE.PointLight(0xe3efff,24,80,2);lamp.position.set(x,31,z);scene.add(lamp);
  }
}
function buildGoal(scene,zSign) {
  const z=zSign*52.5,postMat=makeMat(0xf4f5f6,.24,.22);
  for(const x of [-GOAL_W/2,GOAL_W/2]){
    const post=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,GOAL_H,10),postMat);
    post.position.set(x,GOAL_H/2,z);scene.add(post);
  }
  addBox(scene,0,GOAL_H,z,GOAL_W+.25,.22,.22,postMat);
  const netMat=new THREE.LineBasicMaterial({color:0xe6edf4,transparent:true,opacity:.62});
  const back=z+zSign*3.1,points=[];
  const add=(a,b)=>{points.push(new THREE.Vector3(a[0],a[1],a[2]),new THREE.Vector3(b[0],b[1],b[2]));};
  for(let x=-GOAL_W/2;x<=GOAL_W/2+.01;x+=.65){
    add([x,.07,z],[x,.07,back]);
    add([x,.07,back],[x,GOAL_H,back]);
    add([x,GOAL_H,back],[x,GOAL_H,z]);
  }
  for(let y=.35;y<GOAL_H;y+=.42){
    add([-GOAL_W/2,y,z],[-GOAL_W/2,y,back]);
    add([GOAL_W/2,y,z],[GOAL_W/2,y,back]);
    add([-GOAL_W/2,y,back],[GOAL_W/2,y,back]);
  }
  const netGeo=new THREE.BufferGeometry().setFromPoints(points);
  scene.add(new THREE.LineSegments(netGeo,netMat));
  addBox(scene,0,.035,zSign*55.5,GOAL_W+3,.05,6,makeMat(0x0d2430));
}
function buildStadium() {
  const scene=state.scene;
  scene.background=new THREE.Color(0x071625);
  scene.fog=new THREE.Fog(0x071625,150,260);
  scene.add(new THREE.HemisphereLight(0xdce9ff,0x27402d,2.05));
  const sun=new THREE.DirectionalLight(0xfff1d7,2.15);sun.position.set(-35,80,45);scene.add(sun);
  const ambient=new THREE.AmbientLight(0xffffff,.34);scene.add(ambient);
  addBox(scene,0,-3,0,260,1,270,makeMat(0x0a1825));
  buildStands(scene);
  const grass= new THREE.Mesh(new THREE.PlaneGeometry(FIELD_W,FIELD_L),new THREE.MeshStandardMaterial({map:makeGrassTexture(),roughness:1}));
  grass.rotation.x=-Math.PI/2;grass.position.y=0;scene.add(grass);
  const white=new THREE.LineBasicMaterial({color:0xf4f6ed});
  addLine(scene,-HALF_W,-HALF_L,HALF_W,-HALF_L,white);
  addLine(scene,HALF_W,-HALF_L,HALF_W,HALF_L,white);
  addLine(scene,HALF_W,HALF_L,-HALF_W,HALF_L,white);
  addLine(scene,-HALF_W,HALF_L,-HALF_W,-HALF_L,white);
  addLine(scene,-HALF_W,0,HALF_W,0,white);
  addCircleLine(scene,9.15,white);
  addBox(scene,0,.04,0,.18,.04,.18,makeMat(0xffffff));
  for(const sign of [-1,1]){
    const z=sign*HALF_L;
    addLine(scene,-20.16,z-sign*16.5,20.16,z-sign*16.5,white);
    addLine(scene,-20.16,z, -20.16,z-sign*16.5,white);
    addLine(scene,20.16,z,20.16,z-sign*16.5,white);
    addLine(scene,-9.16,z-sign*5.5,9.16,z-sign*5.5,white);
    addLine(scene,-9.16,z,-9.16,z-sign*5.5,white);
    addLine(scene,9.16,z,9.16,z-sign*5.5,white);
    addCircleLine(scene,.13,white,0,z-sign*11);
    buildGoal(scene,sign);
    const arcPoints=[];
    for(let i=0;i<=40;i++){const a=Math.PI*(.1+.8*i/40);arcPoints.push(new THREE.Vector3(Math.cos(a)*9.15,.06,z-sign*11+Math.sin(a)*9.15));}
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(arcPoints),white));
  }
}
function canvasLabel(text,color) {
  const c=document.createElement('canvas');c.width=128;c.height=64;
  const x=c.getContext('2d');x.clearRect(0,0,128,64);
  x.fillStyle='rgba(4,17,30,.76)';x.roundRect(4,5,120,54,10);x.fill();
  x.fillStyle=color;x.font='bold 34px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(String(text),64,33);
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:true}));
}
const shared={
  head:new THREE.SphereGeometry(.18,12,10),
  torso:new THREE.CylinderGeometry(.225,.275,.62,10,1,false),
  shoulder:new THREE.SphereGeometry(.17,9,7),
  pelvis:new THREE.CylinderGeometry(.22,.255,.24,10),
  upperLeg:new THREE.CapsuleGeometry(.085,.29,3,7),
  lowerLeg:new THREE.CapsuleGeometry(.068,.28,3,7),
  knee:new THREE.SphereGeometry(.077,8,7),
  upperArm:new THREE.CapsuleGeometry(.066,.24,2,7),
  lowerArm:new THREE.CapsuleGeometry(.055,.2,2,7),
  elbow:new THREE.SphereGeometry(.063,7,6),
  hand:new THREE.SphereGeometry(.072,8,7),
  boot:new THREE.BoxGeometry(.17,.105,.3),
  sole:new THREE.BoxGeometry(.175,.035,.31),
  eye:new THREE.SphereGeometry(.027,7,6),
  iris:new THREE.SphereGeometry(.014,6,5)
};
const sharedGeometrySet=new Set(Object.values(shared));
const skinPalette=[0x6a3d27,0x845638,0x9b6946,0x4b2d20,0xb47c55,0x74452e];
const hairPalette=[0x17100c,0x211711,0x33231a,0x3c2a20];
function findMocapClip(clips, patterns) {
  return clips.find(clip => patterns.some(pattern => pattern.test(clip.name)));
}
function setMocapAction(player, name, clip) {
  if (!player.mixer || !clip || player.mocapAction?.getClip() === clip) return;
  const next = player.mixer.clipAction(clip);
  const previous = player.mocapAction;
  next.reset();
  next.enabled = true;
  next.setEffectiveTimeScale(1);
  next.setEffectiveWeight(1);
  const oneShot = ['pass', 'celebrate', 'slide', 'save'].includes(name);
  next.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
  if (oneShot) next.clampWhenFinished = true;
  next.play();
  if (previous) previous.fadeOut(.12);
  next.fadeIn(.12);
  player.mocapAction = next;
  player.mocapClipName = name;
}
function attachMocapVisual(player) {
  if (!mocapTemplate || player.mocapRoot) return;
  const visual = cloneSkinnedModel(mocapTemplate.scene);
  visual.name = 'TAYODE_MOCAP_PLAYER';
  const playerTeam = player.team === 2 ? null : teams[player.team === 0 ? state.homeTeam : state.awayTeam];
  visual.traverse(object => {
    if (object.isMesh) {
      object.castShadow = false;
      object.receiveShadow = false;
      object.frustumCulled = true;
      const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
      const clonedMaterials = sourceMaterials.map(sourceMaterial => {
        const material = sourceMaterial.clone();
        if (playerTeam && material.color) {
          if (/kit[_ ]?red/i.test(material.name)) material.color.setHex(player.keeper ? playerTeam.keeper : playerTeam.color);
          else if (/kit[_ ]?white|sock[_ ]?red/i.test(material.name)) material.color.setHex(playerTeam.trim);
        }
        return material;
      });
      object.material = Array.isArray(object.material) ? clonedMaterials : clonedMaterials[0];
    }
  });
  const bounds = new THREE.Box3().setFromObject(visual);
  const height = Math.max(.001, bounds.max.y - bounds.min.y);
  const scale = 1.78 / height;
  visual.scale.setScalar(scale);
  visual.position.y = -bounds.min.y * scale;
  visual.rotation.y = Math.PI;
  player.root.traverse(object => {
    if (object.isMesh && object !== player.number && object !== player.groundShadow) object.visible = false;
  });
  player.root.add(visual);
  player.mocapRoot = visual;
  player.mocapSkinnedMesh = null;
  visual.traverse(object => { if (!player.mocapSkinnedMesh && object.isSkinnedMesh) player.mocapSkinnedMesh = object; });
  player.mocapKickBones = {
    thigh: visual.getObjectByName('thigh_r') || visual.getObjectByName('thigh_l'),
    calf: visual.getObjectByName('calf_r') || visual.getObjectByName('calf_l'),
    foot: visual.getObjectByName('foot_r') || visual.getObjectByName('foot_l')
  };
  player.mixer = new THREE.AnimationMixer(visual);
  refreshMocapPlayerClips(player);
}
function refreshMocapPlayerClips(player) {
  if (!mocapTemplate || !player.mixer) return;
  player.mocapClips = mocapTemplate.animations;
  player.mocapNames = {
    idle: findMocapClip(player.mocapClips, [/idle/i, /stand/i, /rest/i]),
    walk: findMocapClip(player.mocapClips, [/walk/i]),
    run: findMocapClip(player.mocapClips, [/run/i, /jog/i]),
    sprint: findMocapClip(player.mocapClips, [/TAYODE_SPRINT/i, /sprint/i, /fast.?run/i]),
    pass: findMocapClip(player.mocapClips, [/pass/i, /kick/i, /shoot/i, /shot/i]),
    celebrate: findMocapClip(player.mocapClips, [/TAYODE_CELEBRATE/i, /celebrat/i, /victory/i, /cheer/i, /dance/i]),
    slide: findMocapClip(player.mocapClips, [/TAYODE_SLIDE/i, /slide/i, /dodge/i, /roll/i]),
    save: findMocapClip(player.mocapClips, [/TAYODE_SAVE/i, /save/i, /goalkeeper.?dive/i, /keeper.?save/i, /jump.*air/i, /dive/i])
  };
  setMocapAction(player, 'idle', player.mocapNames.idle || player.mocapNames.walk || player.mocapClips[0]);
}
function parseBoneRetargetClip(targetMesh, sourceGltf, clip, role) {
  const sourceNames = Object.values(KINEMIQ_BONE_MAP);
  const sourceBones = sourceNames.map(name => sourceGltf.scene.getObjectByName(name));
  if (sourceBones.some(bone => !bone)) {
    throw new Error('KinemIQ source skeleton is missing one or more mapped humanoid bones.');
  }
  // KinemIQ carries animated Object3D bones but no skinned mesh.
  // A real THREE.Skeleton lets AnimationMixer resolve named bone tracks via
  // getBoneByName(), while SkeletonUtils samples and bakes the clip to our rig.
  sourceGltf.scene.skeleton = new THREE.Skeleton(sourceBones);
  const sourceClip = sourceGltf.animations?.[0];
  if (!sourceClip) throw new Error('KinemIQ file contains no animation clip.');
  const adapted = retargetClip(targetMesh, sourceGltf.scene, sourceClip, {
    names: KINEMIQ_BONE_MAP,
    hip: 'pelvis',
    fps: 30,
    preserveBonePositions: true,
    preserveBoneMatrix: true
  });
  // RetargetClip emits ".bones[Hips].quaternion" bindings. The target GLB's
  // bones are named scene nodes, so rewrite those bindings for the shared
  // player-root AnimationMixer. This also allows the native Idle/Walk/Run
  // clips and retargeted action clips to share one mixer cleanly.
  for (const track of adapted.tracks) {
    track.name = track.name.replace(/^\.bones\[([^\]]+)\]\./, '$1.');
  }
  adapted.name = 'TAYODE_' + role.toUpperCase();
  return adapted;
}
async function loadKinemIQAnimations(loader) {
  const roles = {
    sprint: './mocap/kinemiq/Run_sprint.glb',
    celebrate: './mocap/kinemiq/Action_dance.glb',
    slide: './mocap/kinemiq/Dodge_roll.glb',
    save: './mocap/kinemiq/Jump_in_the_air.glb'
  };
  const target = (() => {
    let found = null;
    mocapTemplate.scene.traverse(object => { if (!found && object.isSkinnedMesh) found = object; });
    return found;
  })();
  if (!target) throw new Error('Footballer skinned mesh not found for KinemIQ retarget.');
  const retargetedRoles = [];
  const failedRoles = [];
  const failureDetails = [];
  window.__TAYODE_MOCAP_STATUS = { state: 'retargeting', nativeClips: mocapTemplate.animations.map(clip => clip.name), retargetedRoles, failedRoles, failureDetails, error: null };
  for (const [role, url] of Object.entries(roles)) {
    try {
      const source = await loader.loadAsync(url);
      const adapted = parseBoneRetargetClip(target, source, source.animations?.[0], role);
      mocapTemplate.animations.push(adapted);
      retargetedRoles.push(role);
      console.info('TAYODE KinemIQ clip retargeted:', role, adapted.tracks.length, 'tracks');
    } catch (error) {
      failedRoles.push(role);
      failureDetails.push({ role, message: String(error?.message || error) });
      console.error('TAYODE KinemIQ retarget failed:', role, error);
    }
  }
  [...state.players, ...state.officials].forEach(refreshMocapPlayerClips);
  window.__TAYODE_MOCAP_STATUS = { state: failedRoles.length ? 'partial' : 'ready', nativeClips: mocapTemplate.animations.map(clip => clip.name), retargetedRoles: [...retargetedRoles], failedRoles: [...failedRoles], failureDetails: [...failureDetails], error: null };
}
async function loadMocapPlayers() {
  if (mocapLoadStarted || mocapLoadFailed) return;
  mocapLoadStarted = true;
  window.__TAYODE_MOCAP_STATUS = { state: 'loading', nativeClips: [], retargetedRoles: [], failedRoles: [], error: null };
  const loader = new GLTFLoader();
  try {
    const manifestResponse = await fetch('./mocap/asset-manifest.json', { cache: 'no-store' });
    if (!manifestResponse.ok) throw new Error('Mocap manifest HTTP ' + manifestResponse.status);
    const manifest = await manifestResponse.json();
    if (manifest.enabled !== true) {
      mocapLoadFailed = true;
      window.__TAYODE_MOCAP_STATUS = { state: 'disabled', nativeClips: [], retargetedRoles: [], failedRoles: [], error: null };
      console.info('TAYODE GLB asset pack is not installed; procedural player models remain active.');
      return;
    }
    const gltf = await loader.loadAsync('./mocap/' + (manifest.model || 'player.glb'));
    const clips = Array.isArray(gltf.animations) ? gltf.animations : [];
    const hasLocomotion = clips.some(clip => /idle|stand|rest|walk|run|jog/i.test(clip.name));
    const hasSkinnedMesh = (() => {
      let found = false;
      gltf.scene.traverse(object => { if (object.isSkinnedMesh) found = true; });
      return found;
    })();
    if (!hasSkinnedMesh || !clips.length || !hasLocomotion) {
      throw new Error('Footballer GLB requires a skinned model and Idle/Walk/Run clips.');
    }
    mocapTemplate = gltf;
    rememberSharedMocapAssets(gltf);
    [...state.players, ...state.officials].forEach(attachMocapVisual);
    window.__TAYODE_MOCAP_STATUS = { state: 'model-ready', nativeClips: clips.map(clip => clip.name), retargetedRoles: [], failedRoles: [], error: null };
    console.info('TAYODE Footballer GLB ready:', clips.map(clip => clip.name).join(', '));
    await loadKinemIQAnimations(loader);
  } catch (error) {
    mocapLoadFailed = true;
    window.__TAYODE_MOCAP_STATUS = { state: 'error', nativeClips: mocapTemplate?.animations?.map(clip => clip.name) || [], retargetedRoles: [], failedRoles: [], error: String(error?.message || error) };
    console.warn('TAYODE GLB loading failed; procedural player fallback remains active.', error);
  }
}
function addPlayerNumber(root,index,team) {
  const c=document.createElement('canvas');c.width=64;c.height=64;
  const g=c.getContext('2d');
  g.clearRect(0,0,64,64);
  g.fillStyle='#ffffff';g.font='900 43px Arial';g.textAlign='center';g.textBaseline='middle';
  g.shadowColor='#000000';g.shadowBlur=4;g.fillText(String(index===0?'1':index+1),32,33);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
  const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false});
  const number=new THREE.Mesh(new THREE.PlaneGeometry(.14,.16),material);
  number.position.set(0,1.17,-.238);root.add(number);
  return number;
}
function createPlayer(teamId,index,homeColor=null,side=teamId) {
  const isOfficial=side===2;
  const team=isOfficial?{color:0x171b22,trim:0xf5f5f5,keeper:0x171b22}:teams[teamId];
  const root=new THREE.Group();
  const isKeeper=index===0 && !isOfficial;
  const shirtColor=isKeeper?team.keeper:team.color;
  const shirt=makeMat(shirtColor,.72),trim=makeMat(team.trim,.56,.05);
  const skin=makeMat(skinPalette[(index+(side===1?2:0))%skinPalette.length]);
  const shorts=makeMat(isOfficial?0x171b22:team.color,.75);
  const socks=makeMat(isOfficial?0xe8edf2:team.trim,.72);
  const boots=makeMat(0x101419,.38,.16);
  const hairMat=makeMat(hairPalette[(index+(side===1?1:0))%hairPalette.length],.92);
  const height=0.96+(index%4)*.018;
  root.scale.set(1,height,1);

  const torso=new THREE.Mesh(shared.torso,shirt);
  torso.position.y=1.17;root.add(torso);
  for(const x of [-.205,.205]){
    const shoulder=new THREE.Mesh(shared.shoulder,shirt);
    shoulder.position.set(x,1.39,0);shoulder.scale.set(1,.77,.94);root.add(shoulder);
  }
  const shortMesh=new THREE.Mesh(shared.pelvis,shorts);shortMesh.position.y=.76;root.add(shortMesh);
  const collar=new THREE.Mesh(new THREE.TorusGeometry(.105,.026,6,14),trim);
  collar.rotation.x=Math.PI/2;collar.position.set(0,1.485,-.015);root.add(collar);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(.065,.078,.15,9),skin);
  neck.position.y=1.51;root.add(neck);
  const head=new THREE.Mesh(shared.head,skin);head.position.set(0,1.72,-.012);root.add(head);
  const hairStyle=index%4;
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.184,10,8,0,TAU,0,Math.PI*.51),hairMat);
  hair.position.set(0,1.765,.008);
  hair.scale.set(hairStyle===1?1.12:hairStyle===2?.94:1,hairStyle===1?1.16:.92,hairStyle===3?1.12:1);
  root.add(hair);
  if(hairStyle===1){
    const curls=new THREE.Mesh(new THREE.SphereGeometry(.13,8,6),hairMat);
    curls.position.set(0,1.84,.01);curls.scale.set(1.15,.72,1.08);root.add(curls);
  } else if(hairStyle===3){
    const crest=new THREE.Mesh(new THREE.BoxGeometry(.12,.08,.23),hairMat);
    crest.position.set(0,1.87,.015);root.add(crest);
  }
  for(const x of [-.181,.181]){
    const ear=new THREE.Mesh(new THREE.SphereGeometry(.044,7,6),skin);
    ear.position.set(x,1.71,-.005);root.add(ear);
  }
  for(const x of [-.063,.063]){
    const eye=new THREE.Mesh(shared.eye,makeMat(0xf8f8f6));
    eye.position.set(x,1.735,-.166);root.add(eye);
    const iris=new THREE.Mesh(shared.iris,makeMat(0x211a16));
    iris.position.set(x,1.735,-.189);root.add(iris);
    const brow=new THREE.Mesh(new THREE.BoxGeometry(.064,.014,.025),hairMat);
    brow.position.set(x,1.78,-.168);root.add(brow);
  }
  const nose=new THREE.Mesh(new THREE.SphereGeometry(.035,7,6),skin);
  nose.position.set(0,1.697,-.183);nose.scale.set(.72,.82,.85);root.add(nose);
  const mouth=new THREE.Mesh(new THREE.BoxGeometry(.058,.012,.014),makeMat(0x41251e));
  mouth.position.set(0,1.655,-.171);root.add(mouth);

  const kitStyle=(teamId+(isOfficial?1:0))%3;
  if(!isOfficial && kitStyle===0){
    for(const x of [-.105,.105]){
      const stripe=new THREE.Mesh(new THREE.BoxGeometry(.045,.48,.012),trim);
      stripe.position.set(x,1.17,-.22);root.add(stripe);
    }
  } else if(!isOfficial && kitStyle===1){
    for(const y of [1.01,1.18,1.35]){
      const band=new THREE.Mesh(new THREE.TorusGeometry(.216,.018,4,16),trim);
      band.position.y=y;band.rotation.x=Math.PI/2;root.add(band);
    }
  } else {
    const chestMark=new THREE.Mesh(new THREE.BoxGeometry(.09,.11,.018),trim);
    chestMark.position.set(.13,1.32,-.225);root.add(chestMark);
  }
  const number=addPlayerNumber(root,index,team);
  const groundShadow=new THREE.Mesh(
    new THREE.CircleGeometry(.29,12),
    new THREE.MeshBasicMaterial({color:0x06100a,transparent:true,opacity:.27,depthWrite:false})
  );
  groundShadow.userData.keepProcedural=true;
  groundShadow.rotation.x=-Math.PI/2;groundShadow.position.y=.025;root.add(groundShadow);
  number.userData.keepProcedural=true;
  const sleeveTrim=[];
  for(const x of [-.245,.245]){
    const cuff=new THREE.Mesh(new THREE.TorusGeometry(.068,.012,4,10),trim);
    cuff.position.set(x,1.27,0);cuff.rotation.z=Math.PI/2;root.add(cuff);
    sleeveTrim.push(cuff);
  }

  const legs=[];
  const arms=[];
  for(const x of [-1,1]){
    const hip=new THREE.Group();hip.position.set(x*.125,.69,0);root.add(hip);
    const upper=new THREE.Mesh(shared.upperLeg,shorts);upper.position.y=-.17;hip.add(upper);
    const knee=new THREE.Mesh(shared.knee,skin);knee.position.y=-.34;hip.add(knee);
    const shin=new THREE.Group();shin.position.y=-.35;hip.add(shin);
    const sock=new THREE.Mesh(shared.lowerLeg,socks);sock.position.y=-.155;shin.add(sock);
    const sockBand=new THREE.Mesh(new THREE.TorusGeometry(.069,.012,4,10),trim);
    sockBand.position.y=-.035;shin.add(sockBand);
    const boot=new THREE.Mesh(shared.boot,boots);boot.position.set(0,-.33,-.075);shin.add(boot);
    const sole=new THREE.Mesh(shared.sole,makeMat(0x080a0c,.5));sole.position.set(0,-.388,-.075);shin.add(sole);
    legs.push({hip,shin,foot:boot,side:x});

    const shoulder=new THREE.Group();shoulder.position.set(x*.255,1.38,0);root.add(shoulder);
    const upperArm=new THREE.Mesh(shared.upperArm,shirt);upperArm.position.y=-.125;shoulder.add(upperArm);
    const elbow=new THREE.Mesh(shared.elbow,skin);elbow.position.y=-.265;shoulder.add(elbow);
    const forearm=new THREE.Group();forearm.position.y=-.275;shoulder.add(forearm);
    const lowerArm=new THREE.Mesh(shared.lowerArm,skin);lowerArm.position.y=-.105;forearm.add(lowerArm);
    const glove=isKeeper?trim:skin;
    const hand=new THREE.Mesh(shared.hand,glove);hand.position.y=-.22;forearm.add(hand);
    if(isKeeper){
      const gloveCuff=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.065,8),trim);
      gloveCuff.position.y=-.18;forearm.add(gloveCuff);
    }
    if(index===9 && x===-1 && !isOfficial){
      const captainBand=new THREE.Mesh(new THREE.CylinderGeometry(.079,.079,.055,9),trim);
      captainBand.position.set(0,-.045,0);shoulder.add(captainBand);
    }
    arms.push({shoulder,forearm,side:x});
  }

  if(index%5===2 && !isOfficial){
    const band=new THREE.Mesh(new THREE.TorusGeometry(.187,.018,5,16),trim);
    band.position.y=1.76;band.rotation.x=Math.PI/2;root.add(band);
  }
  const label=canvasLabel(isOfficial?(index===12?'REF':'AR'):(index===0?'GK':index+1),side===0?'#f4c542':'#ffffff');
  label.position.set(0,2.18,0);label.scale.set(.62,.3,1);root.add(label);
  root.rotation.y=side===0?0:Math.PI;
  state.scene.add(root);
  const player={root,team:side,index,legs,arms,base:new THREE.Vector3(),speed:0,
    phase:Math.random()*TAU,stamina:100,keeper:isKeeper,label,number,groundShadow,homeColor,
    kickTimer:0,celebration:0,saveTimer:0,slideTimer:0,mixer:null,mocapRoot:null,mocapSkinnedMesh:null,mocapAction:null,mocapClipName:'',mocapAccumulator:0};
  loadMocapPlayers();
  if(mocapTemplate)attachMocapVisual(player);
  return player;
}
function createBall() {
  const group=new THREE.Group();
  const white=makeMat(0xf8f8f4,.34),black=makeMat(0x15191e,.5);
  const core=new THREE.Mesh(new THREE.SphereGeometry(.34,24,18),white);group.add(core);
  const patches=12,goldenAngle=Math.PI*(3-Math.sqrt(5));
  for(let i=0;i<patches;i++){
    const y=1-(i/(patches-1))*2;
    const radius=Math.sqrt(1-y*y),theta=goldenAngle*i;
    const normal=new THREE.Vector3(Math.cos(theta)*radius,y,Math.sin(theta)*radius).normalize();
    const patch=new THREE.Mesh(new THREE.CircleGeometry(.075,5),black);
    patch.position.copy(normal).multiplyScalar(.337);
    patch.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
    group.add(patch);
  }
  group.position.set(0,.35,0);state.scene.add(group);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(.48,20),new THREE.MeshBasicMaterial({color:0x07130b,transparent:true,opacity:.25,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.035;state.scene.add(shadow);
  return {mesh:group,shadow,velocity:new THREE.Vector3(),height:0,spin:new THREE.Vector3(),lastOwner:0};
}
function disposePlayerModel(player) {
  const materials=new Set(),textures=new Set(),geometries=new Set();
  player.root.traverse(object=>{
    if(object.geometry && !sharedGeometrySet.has(object.geometry) && !mocapSharedGeometries.has(object.geometry) && !geometries.has(object.geometry)){
      geometries.add(object.geometry);object.geometry.dispose();
    }
    if(object.material){
      const list=Array.isArray(object.material)?object.material:[object.material];
      list.forEach(material=>materials.add(material));
    }
  });
  materials.forEach(material=>{
    if(material.map && !mocapSharedTextures.has(material.map))textures.add(material.map);
    material.dispose();
  });
  textures.forEach(texture=>texture.dispose());
  state.scene.remove(player.root);
}
function createTeamsOnPitch() {
  state.players.forEach(disposePlayerModel);
  state.players=[];state.officials.forEach(disposePlayerModel);state.officials=[];
  const shape=formations[state.formation];
  for(let t=0;t<2;t++){
    for(let i=0;i<11;i++){
      const p=createPlayer(t===0?state.homeTeam:state.awayTeam,i,null,t);
      const [x,z]=shape[i];
      p.base.set(t===0?x:-x,0,t===0?z:-z);
      p.root.position.set(p.base.x,0,p.base.z);
      state.players.push(p);
    }
  }
  const ref=createPlayer(2,12,null,2);ref.root.scale.set(.88,.96,.88);ref.root.position.set(0,0,5);ref.root.rotation.y=Math.PI*.5;state.officials.push(ref);
  for(const sign of [-1,1]){
    const l=createPlayer(2,13,null,2);l.root.scale.set(.68,.75,.68);l.root.position.set(sign*34,0,sign*-2);l.root.rotation.y=sign<0?Math.PI/2:-Math.PI/2;state.officials.push(l);
  }
  state.active=9;state.owner=9;state.lastTouch=0;
}
function bootEngine() {
  if(state.renderer)return;
  state.scene=new THREE.Scene();
  state.camera=new THREE.PerspectiveCamera(43,window.innerWidth/window.innerHeight,.1,360);
  state.camera.position.set(0,83,112);state.camera.lookAt(0,0,0);
  const lowMemory=(navigator.deviceMemory||4)<=3;
  const renderer=new THREE.WebGLRenderer({canvas:$('gameCanvas'),antialias:!lowMemory,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,lowMemory?1.15:1.55));
  renderer.setSize(window.innerWidth,window.innerHeight,false);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;
  state.renderer=renderer;
  buildStadium();
  state.ball=createBall();
  window.addEventListener('resize',resizeRenderer);
}
function resizeRenderer() {
  if(!state.renderer)return;
  state.camera.aspect=window.innerWidth/window.innerHeight;
  state.camera.updateProjectionMatrix();
  state.renderer.setSize(window.innerWidth,window.innerHeight,false);
}
function startMatch() {
  state.homeTeam=Number($('homeTeam').value);
  state.awayTeam=Number($('awayTeam').value);
  state.formation=$('formation').value;
  if(state.mode==='career'){state.homeTeam=state.career.club;state.awayTeam=careerOpponent();$('homeTeam').value=String(state.homeTeam);$('awayTeam').value=String(state.awayTeam);}
  if(state.mode==='league'){
    const pair=fixturesForRound(state.leagueRound%30).find(p=>p.includes(state.homeTeam));
    if(pair){state.awayTeam=pair[0]===state.homeTeam?pair[1]:pair[0];}
    $('awayTeam').value=String(state.awayTeam);
  }
  if(state.homeTeam===state.awayTeam){
    state.awayTeam=(state.homeTeam+1)%teams.length;
    $('awayTeam').value=String(state.awayTeam);
  }
  try{bootEngine();}catch(e){showToast('Kifaa hiki hakijawasha 3D WebGL. Sasisha Android System WebView.');return;}
  createTeamsOnPitch();
  state.score=[0,0];state.seconds=0;state.playing=true;state.paused=false;state.ended=false;state.halftime=false;state.resultSaved=false;
  state.active=6;state.owner=6;state.lastTouch=0;state.restart=null;state.restartDelay=0;state.aiTimer=0;state.clockUi=0;
  state.players[6].root.position.set(0,0,1.1);
  state.ball.mesh.position.set(0,.35,0);state.ball.velocity.set(0,0,0);state.ball.height=0;
  $('homeName').textContent=teams[state.homeTeam].short;
  $('awayName').textContent=teams[state.awayTeam].short;
  $('scoreValue').textContent='0 - 0';$('clockValue').textContent='00:00';
  $('competitionName').textContent=state.mode==='league'?'LIGI KUU TANZANIA':state.mode==='cup'?'KOMBE LA TAYODE':state.mode==='career'?'CAREER · '+teams[state.career.club].short+' · MSIMU '+state.career.season:'MECHI YA KIRAFIKI';
  $('menu').classList.add('hidden');$('leaguePanel').classList.add('hidden');
  $('matchHud').classList.remove('hidden');$('controls').classList.remove('hidden');
  $('pausePanel').classList.add('hidden');
  if(state.mode==='league')showToast('RAUNDI '+(state.leagueRound+1)+' · '+teams[state.homeTeam].name+' dhidi ya '+teams[state.awayTeam].name,3300);
  else showToast('MECHI INAANZA · DAKIKA 90',2300);
  state.lastFrame=performance.now();
  if(!state.raf)state.raf=requestAnimationFrame(loop);
}
function setPause(value) {
  state.paused=value;
  $('pausePanel').classList.toggle('hidden',!value);
  if(value)$('pauseTitle').textContent=state.ended?'MECHI IMEISHA':'MECHI IMESIMAMISHWA';
}
function updateHud() {
  $('scoreValue').textContent=state.score[0]+' - '+state.score[1];
  const minute=Math.min(90,Math.floor(state.seconds/480*90));
  const m=String(minute).padStart(2,'0');
  $('clockValue').textContent=m+':00';
}
function restartBall(type,team,x=0,z=0) {
  state.restart=type;state.restartTeam=team;state.owner=null;
  state.restartDelay=team===0?0:1.05;
  state.ball.mesh.position.set(x,.35,z);state.ball.velocity.set(0,0,0);state.ball.height=0;
  showToast(type==='corner'?'KONA · GUSA MPIRA':type==='throw'?'THROW-IN · RUDISHA MPIRA':type==='goal'?'GOAL KICK':'FREE KICK · TUPA MPIRA',2600);
  $('restartBtn').classList.toggle('hidden',team!==0);
}
function takeRestart() {
  if(!state.restart)return;
  const type=state.restart,team=state.restartTeam;
  state.noOffsideNextPass=['corner','throw','goal'].includes(type);
  const nearest=nearestPlayer(team,state.ball.mesh.position);
  const playerIndex=nearest.index;
  if(playerIndex>=0){
    if(team===0)state.active=playerIndex;
    state.owner=playerIndex;
    state.lastTouch=team;
    const player=state.players[playerIndex];
    player.root.position.set(state.ball.mesh.position.x,0,state.ball.mesh.position.z+(team===0?1:-1));
    player.root.rotation.y=team===0?0:Math.PI;
    player.speed=0;
  }
  state.restart=null;state.restartDelay=0;$('restartBtn').classList.add('hidden');
}
function nearestPlayer(team,position) {
  let best=-1,dist=Infinity;
  for(let i=team*11;i<team*11+11;i++){
    const p=state.players[i];const d=p.root.position.distanceTo(position);
    if(d<dist){dist=d;best=i;}
  }
  return {index:best,distance:dist};
}
function activePlayer() { return state.players[state.active]; }
function movePlayerTo(p,target,dt,maxSpeed=7.6) {
  const dx=target.x-p.root.position.x,dz=target.z-p.root.position.z;
  const d=Math.hypot(dx,dz);
  if(d<.08){p.speed=0;return;}
  const amount=Math.min(d,maxSpeed*dt);
  p.root.position.x+=dx/d*amount;p.root.position.z+=dz/d*amount;
  p.root.position.x=THREE.MathUtils.clamp(p.root.position.x,-HALF_W+1,HALF_W-1);
  p.root.position.z=THREE.MathUtils.clamp(p.root.position.z,-HALF_L+1,HALF_L-1);
  p.root.rotation.y=Math.atan2(dx,-dz);
  p.speed=amount/Math.max(dt,.001);
}
function animatePlayer(p,dt) {
  p.phase+=dt*(5+p.speed*.56);
  if(p.mixer && p.mocapRoot){
    const moving=p.speed>7.5?'sprint':p.speed>1.2?(p.speed>5.5?'run':'walk'):'idle';
    const desired=p.slideTimer>0?'slide':p.saveTimer>0?'save':p.celebration>0?'celebrate':p.kickTimer>0?'pass':moving;
    const clip=p.mocapNames[desired] || (moving==='sprint'?p.mocapNames.run:null) || p.mocapNames[moving] || p.mocapNames.idle;
    if(clip)setMocapAction(p,desired,clip);
    p.kickTimer=Math.max(0,p.kickTimer-dt);
    p.celebration=Math.max(0,p.celebration-dt);
    p.saveTimer=Math.max(0,p.saveTimer-dt);
    p.slideTimer=Math.max(0,p.slideTimer-dt);
    p.root.position.y=0;p.root.rotation.z=0;
    p.mocapAccumulator+=dt;
    const interval=(navigator.deviceMemory||4)<=3?1/30:1/60;
    // Kick input must update every frame so its additive joint pose does not accumulate.
    if(p.mocapAccumulator>=interval || p.kickTimer>0){
      p.mixer.update(p.mocapAccumulator);
      p.mocapAccumulator=0;
      if(p.kickTimer>0 && p.mocapKickBones?.thigh){
        const progress=THREE.MathUtils.clamp(1-p.kickTimer/.42,0,1);
        const pulse=Math.sin(progress*Math.PI);
        const axis=new THREE.Vector3(1,0,0);
        p.mocapKickBones.thigh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis,-1.05*pulse));
        if(p.mocapKickBones.calf)p.mocapKickBones.calf.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis,.52*pulse));
        if(p.mocapKickBones.foot)p.mocapKickBones.foot.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis,-.18*pulse));
      }
    }
    return;
  }
  const run=THREE.MathUtils.clamp(p.speed/5.4,0,1);
  const swing=Math.sin(p.phase)*run*.74;
  for(let i=0;i<2;i++){
    const leg=p.legs[i],sign=i===0?1:-1;
    leg.hip.rotation.x=swing*sign;
    leg.shin.rotation.x=Math.max(0,Math.sin(p.phase+sign*.8))*run*.82;
    leg.foot.rotation.x=-leg.shin.rotation.x*.25;
    const arm=p.arms[i];
    arm.shoulder.rotation.x=-swing*sign*.7;
    arm.shoulder.rotation.z=sign*.08;
    arm.forearm.rotation.x=.18+Math.max(0,Math.sin(p.phase+sign*.65))*run*.48;
  }
  if(p.kickTimer>0){
    p.kickTimer=Math.max(0,p.kickTimer-dt);
    const pulse=p.kickTimer/.42;
    p.legs[1].hip.rotation.x=-1.05*pulse;
    p.legs[1].shin.rotation.x=.48*pulse;
  }
  p.root.position.y=Math.abs(Math.sin(p.phase*2))*.045*run;
  p.root.rotation.z=THREE.MathUtils.clamp(p.speed/11,-.12,.12);
  if(p.celebration>0){
    p.celebration=Math.max(0,p.celebration-dt);
    const cheer=Math.sin((1.1-p.celebration)*13)*.24;
    p.arms[0].shoulder.rotation.z=-.85-cheer;
    p.arms[1].shoulder.rotation.z=.85+cheer;
  }
  if(p.saveTimer>0){
    p.saveTimer=Math.max(0,p.saveTimer-dt);
    const dive=p.saveTimer/.62;
    p.root.rotation.z=.68*dive;
    p.root.rotation.x=-.12*dive;
    p.arms[0].shoulder.rotation.z=-1.05*dive;
    p.arms[1].shoulder.rotation.z=1.05*dive;
    p.legs[0].hip.rotation.x=-.55*dive;
    p.legs[1].hip.rotation.x=.45*dive;
  }
}
function updatePlayers(dt) {
  const ballPos=state.ball.mesh.position;
  const carrier=Number.isInteger(state.owner)?state.players[state.owner]:null;
  const nearHome=nearestPlayer(0,ballPos),nearAway=nearestPlayer(1,ballPos);
  for(let i=0;i<22;i++){
    const p=state.players[i],team=p.team,local=i%11;
    if(i===state.active){ 
      const j=state.joystick;
      const speed=state.sprint&&p.stamina>2?10.3:7.4;
      const next=new THREE.Vector3(p.root.position.x+j.x*speed*dt,0,p.root.position.z+j.y*speed*dt);
      next.x=THREE.MathUtils.clamp(next.x,-HALF_W+1,HALF_W-1);
      next.z=THREE.MathUtils.clamp(next.z,-HALF_L+1,HALF_L-1);
      const dist=p.root.position.distanceTo(next);
      p.root.position.copy(next);p.speed=dist/Math.max(dt,.001);
      if(Math.abs(j.x)+Math.abs(j.y)>.05)p.root.rotation.y=Math.atan2(j.x,-j.y);
      p.stamina=Math.max(0,p.stamina-(state.sprint?dt*4.4:-dt*1.6));
    } else {
      const base=p.base;
      const target=base.clone();
      const direction=team===0?-1:1;
      target.x+=THREE.MathUtils.clamp(ballPos.x*.18,-8,8);
      target.z+=THREE.MathUtils.clamp(ballPos.z*.18,-10,10);
      if(local===0){const ownGoalZ=team===0?HALF_L-1.35:-HALF_L+1.35;target.x=THREE.MathUtils.clamp(ballPos.x*.55,-6.8,6.8);target.z=ownGoalZ;if(Math.abs(ballPos.z-ownGoalZ)<19)target.x=THREE.MathUtils.clamp(ballPos.x,-6.8,6.8);}
      const chaser=team===0?nearHome:nearAway;
      if((!carrier || carrier.team!==team) && chaser.index===i && local!==0) {
        target.x=ballPos.x;target.z=ballPos.z;
      } else if(carrier && carrier.team===team && (local===9||local===10)){
        target.z+=direction*-5;
      }
      if(carrier===p){
        target.x+=0;
        target.z+=direction*-2;
      }
      const speed=local===0?5.0:6.1;
      movePlayerTo(p,target,dt,speed);
    }
    animatePlayer(p,dt);
  }
  for(const p of state.officials){
    const t=new THREE.Vector3(ballPos.x*.35,0,ballPos.z*.45);
    movePlayerTo(p,t,dt,4.2);animatePlayer(p,dt);
  }
}
function pickUpBall() {
  if(state.owner!==null)return;
  const pos=state.ball.mesh.position;
  let best=-1,dist=1.55;
  for(let i=0;i<22;i++){
    const p=state.players[i];
    const d=Math.hypot(p.root.position.x-pos.x,p.root.position.z-pos.z);
    if(d<dist && state.ball.height<1.15){best=i;dist=d;}
  }
  if(best>=0){state.owner=best;state.lastTouch=state.players[best].team;state.ball.velocity.set(0,0,0);}
}
function releaseBall(target,power,lift=0) {
  const owner=Number.isInteger(state.owner)?state.players[state.owner]:activePlayer();
  const pos=owner.root.position;
  state.ball.mesh.position.set(pos.x,.42,pos.z+(owner.team===0?-.75:.75));
  state.ball.height=.42;
  state.ball.velocity.set(target.x*power,lift,target.z*power);
  state.ball.lastOwner=owner.team;
  state.lastTouch=owner.team;state.owner=null;state.restart=null;state.noOffsideNextPass=false;
}
function attemptPass() {
  if(!state.playing||state.paused)return;
  // If another home player has possession, transfer control to that carrier.
  if(Number.isInteger(state.owner) && state.players[state.owner]?.team===0 && state.owner!==state.active){
    state.active=state.owner;
  }
  let pos=state.ball.mesh.position;
  if(state.owner!==state.active){
    const pNow=activePlayer();
    const distance=Math.hypot(pNow.root.position.x-pos.x,pNow.root.position.z-pos.z);
    if(distance<3.8 && (state.owner===null || state.players[state.owner]?.team!==0)){
      state.owner=state.active;state.lastTouch=0;
    } else {
      window.__TAYODE_LAST_ACTION={type:'pass',success:false,reason:'not-in-possession',distance:Number(distance.toFixed(2))};
      showToast('MILIKI MPIRA KWANZA · BADILI Mchezaji au KARIBIA MPIRA');
      return;
    }
  }
  const p=activePlayer();
  pos=state.ball.mesh.position;
  const defenders=state.players.slice(11,22).map(q=>q.root.position.z).sort((a,b)=>a-b);
  const offsideLine=defenders.length?defenders[1]:-30;
  const candidates=[];
  for(let i=0;i<11;i++){
    if(i===state.active)continue;
    const teammate=state.players[i];
    const distance=teammate.root.position.distanceTo(p.root.position);
    if(distance>38)continue;
    const forward=teammate.root.position.z<p.root.position.z-0.8;
    const offside=!state.noOffsideNextPass && pos.z<0 && forward && teammate.root.position.z<offsideLine-1;
    candidates.push({player:teammate,distance,forward,offside});
  }
  const onside=candidates.filter(item=>!item.offside);
  const pool=onside.length?onside:candidates;
  pool.sort((a,b)=>{
    if(a.forward!==b.forward)return a.forward?-1:1;
    return a.distance-b.distance;
  });
  const targetPlayer=pool[0]?.player;
  const target=targetPlayer?targetPlayer.root.position.clone():new THREE.Vector3(p.root.position.x,0,p.root.position.z-10);
  const dir=target.sub(p.root.position);
  dir.y=0;
  if(dir.lengthSq()<.001)dir.set(0,0,-1);
  dir.normalize();
  p.kickTimer=.42;
  releaseBall(dir,16.5,.9);
  window.__TAYODE_LAST_ACTION={type:'pass',success:true,receiver:targetPlayer?.index??null,power:16.5};
  showToast('PASI IMEPIGWA · '+(targetPlayer?'MWENZAKO '+(targetPlayer.index+1):'MPIRA MBELE'));
}
function attemptShot() {
  if(!state.playing||state.paused)return;
  const pos=state.ball.mesh.position;
  if(state.owner!==state.active){
    if(Math.hypot(activePlayer().root.position.x-pos.x,activePlayer().root.position.z-pos.z)<2.0){state.owner=state.active;}
    else {showToast('MPIRA U MBALI NAWE');return;}
  }
  const p=activePlayer();
  const goalX=-pos.x*.13;
  const dir=new THREE.Vector3(goalX-pos.x,0,-1).normalize();
  p.kickTimer=.42;releaseBall(dir,30,1.8);
  p.stamina=Math.max(0,p.stamina-1.5);
  showToast('SHUTI LIMEPIGWA');
}
function attemptCross() {
  if(!state.playing||state.paused)return;
  const pos=state.ball.mesh.position;
  if(state.owner!==state.active){showToast('MILIKI MPIRA KWANZA');return;}
  const sign=pos.x>0?-1:1;
  const dir=new THREE.Vector3(-sign*.65,0,-.76).normalize();
  activePlayer().kickTimer=.42;releaseBall(dir,19,7.2);showToast('CROSS YA JUU');
}
function attemptTackle() {
  const p=activePlayer(),pos=state.ball.mesh.position;
  if(state.owner!==null && state.players[state.owner].team===0){showToast('TAYARI UNAMILIKI MPIRA');return;}
  const d=Math.hypot(p.root.position.x-pos.x,p.root.position.z-pos.z);
  if(d<2.25){state.owner=state.active;state.lastTouch=0;state.ball.velocity.set(0,0,0);p.slideTimer=.72;showToast('UMEPORA MPIRA!');}
  else showToast('SONGEA KARIBU KWA MPIRA');
}
function aiThink(dt) {
  state.aiTimer+=dt;
  if(state.aiTimer<.8)return;
  state.aiTimer=0;
  if(state.owner===null)return;
  const p=state.players[state.owner];
  if(p.team===1){
    const goalDist=HALF_L-p.root.position.z;
    if(goalDist<29 && Math.random()<.54){
      const dir=new THREE.Vector3(-p.root.position.x*.13,0,1).normalize();
      releaseBall(dir,24,1.5);
    } else if(Math.random()<.28){
      let target=state.players.slice(11,22).filter(q=>q!==p).sort((a,b)=>a.root.position.distanceTo(p.root.position)-b.root.position.distanceTo(p.root.position))[0];
      if(target){const dir=target.root.position.clone().sub(p.root.position);dir.y=0;dir.normalize();releaseBall(dir,13,.4);}
    }
  } else if(p.team===0 && p.index!==state.active && Math.random()<.23){
    state.active=nearestPlayer(0,state.ball.mesh.position).index;
  }
  if(state.owner===null && !state.restart){
    const near=nearestPlayer(0,state.ball.mesh.position);
    if(near.index>=0 && near.distance<7.5)state.active=near.index;
  }
}
function collideGoalFrame(ball) {
  const pos=ball.mesh.position;
  for(const sign of [-1,1]){
    const z=sign*HALF_L;
    for(const x of [-GOAL_W/2,GOAL_W/2]){
      const dx=pos.x-x,dz=pos.z-z;
      const distance=Math.hypot(dx,dz);
      if(distance<.48 && pos.y<GOAL_H+.18 && pos.y>.04){
        const safeDistance=Math.max(.001,distance),nx=dx/safeDistance,nz=dz/safeDistance;
        const dot=ball.velocity.x*nx+ball.velocity.z*nz;
        if(dot<0){ball.velocity.x-=1.65*dot*nx;ball.velocity.z-=1.65*dot*nz;}
        pos.x=x+nx*.49;pos.z=z+nz*.49;
        showToast('NGUZO! · POST',850);
        return true;
      }
    }
    if(Math.abs(pos.z-z)<.42 && Math.abs(pos.x)<GOAL_W/2 && Math.abs(pos.y-GOAL_H)<.43){
      ball.velocity.y=Math.abs(ball.velocity.y)*.68+1.1;
      pos.y=GOAL_H+.38;
      showToast('CROSSBAR!',900);
      return true;
    }
  }
  return false;
}
function handleBall(dt) {
  const ball=state.ball, pos=ball.mesh.position;
  if(Number.isInteger(state.owner)){
    const p=state.players[state.owner];
    const front=new THREE.Vector3(0,0,-.76).applyQuaternion(p.root.quaternion);
    pos.x=p.root.position.x+front.x;pos.z=p.root.position.z+front.z;pos.y=.35+Math.max(0,Math.sin(p.phase*2))*.05;
    ball.velocity.set(0,0,0);ball.height=pos.y;
  } else {
    ball.velocity.y-=17*dt;
    pos.x+=ball.velocity.x*dt;pos.z+=ball.velocity.z*dt;pos.y+=ball.velocity.y*dt;
    if(pos.y<.34){pos.y=.34;ball.velocity.y*=-.33;if(Math.abs(ball.velocity.y)<1.1)ball.velocity.y=0;}
    ball.velocity.x*=Math.pow(.985,dt*60);ball.velocity.z*=Math.pow(.985,dt*60);
    ball.mesh.rotation.x+=ball.velocity.z*dt*1.8;ball.mesh.rotation.z-=ball.velocity.x*dt*1.8;
    ball.height=pos.y;
    if(state.owner===null){
      for(const keeperIndex of [0,11]){
        const keeper=state.players[keeperIndex];
        const distance=Math.hypot(keeper.root.position.x-pos.x,keeper.root.position.z-pos.z);
        if(distance<1.8 && pos.y<GOAL_H+.35){
          state.owner=keeperIndex;state.lastTouch=keeper.team;
          keeper.saveTimer=.62;
          ball.velocity.set(0,0,0);ball.height=.35;
          showToast(keeper.team===0?'KIPA AMEOKOA!':'GREAT GOALKEEPER SAVE!',1200);
          break;
        }
      }
    }
    pickUpBall();
  }
  ball.shadow.position.set(pos.x,.035,pos.z);
  ball.shadow.scale.setScalar(1+Math.max(0,pos.y-.35)*.12);
  if(Number.isInteger(state.owner))return;
  collideGoalFrame(ball);
  if(pos.z<-HALF_L && Math.abs(pos.x)<GOAL_W/2 && pos.y<GOAL_H){
    scoreGoal(0);return;
  }
  if(pos.z>HALF_L && Math.abs(pos.x)<GOAL_W/2 && pos.y<GOAL_H){
    scoreGoal(1);return;
  }
  if(Math.abs(pos.z)>HALF_L+1.5){
    const attackingTeam=pos.z<0?0:1;
    if(state.lastTouch===attackingTeam){
      restartBall('goal',1-attackingTeam,0,Math.sign(pos.z)*(HALF_L-8));
    } else {
      const x=Math.sign(pos.x||1)*(HALF_W-.6);
      restartBall('corner',attackingTeam,x,Math.sign(pos.z)*(HALF_L-1));
    }
  } else if(Math.abs(pos.x)>HALF_W+1.1){
    restartBall('throw',1-state.lastTouch,Math.sign(pos.x)*(HALF_W-1),THREE.MathUtils.clamp(pos.z,-HALF_L+2,HALF_L-2));
  }
}
function scoreGoal(team) {
  state.score[team]++;
  state.owner=null;state.ball.velocity.set(0,0,0);
  state.players.filter(p=>p.team===team).slice(8,11).forEach(p=>p.celebration=1.1);
  showToast(team===0?'GOOOOAL! TAYODE!':'GOAL · '+teams[state.awayTeam].name,3000);
  updateHud();
  setTimeout(()=>{
    if(!state.playing||state.ended)return;
    state.ball.mesh.position.set(0,.35,0);
    state.owner=team===0?20:9;
    state.players[state.owner].root.position.set(0,0,team===0?-2:2);
    state.lastTouch=1-team;
    state.restart=null;$('restartBtn').classList.add('hidden');
  },1900);
}
function finishMatch() {
  state.ended=true;state.playing=false;state.owner=null;
  if(state.mode==='career'&&!state.resultSaved){state.resultSaved=true;completeCareerMatch();}
  if(state.mode==='league'&&!state.resultSaved){
    state.resultSaved=true;
    simulateOtherLeagueGames(state.homeTeam,state.awayTeam);
    updateTable(state.homeTeam,state.awayTeam,state.score[0],state.score[1]);
    state.leagueRound=(state.leagueRound+1)%30;
    storageWrite('tayode-football-round',state.leagueRound);
  }
  $('pauseTitle').textContent='MECHI IMEISHA';
  $('pauseMessage').textContent='MATOKEO: '+teams[state.homeTeam].name+' '+state.score[0]+' - '+state.score[1]+' '+teams[state.awayTeam].name;
  $('resumeBtn').classList.add('hidden');
  $('pausePanel').classList.remove('hidden');
  $('pauseBtn').textContent='MENU';
}
function updateGame(dt) {
  if(!state.playing||state.paused)return;
  state.seconds+=dt;
  if(state.restart && state.restartTeam===1){
    state.restartDelay-=dt;
    if(state.restartDelay<=0)takeRestart();
  }
  const minute=Math.min(90,Math.floor(state.seconds/480*90));
  if(minute>=45&&!state.halftime){
    state.halftime=true;state.paused=true;
    $('pauseTitle').textContent='MAPUMZIKO';
    $('pauseMessage').textContent='Matokeo ya kipindi cha kwanza: '+state.score[0]+' - '+state.score[1];
    $('resumeBtn').classList.remove('hidden');$('pausePanel').classList.remove('hidden');
  }
  if(minute>=90){finishMatch();return;}
  updatePlayers(dt);handleBall(dt);aiThink(dt);
  if(state.clockUi>0.22){state.clockUi=0;updateHud();}else state.clockUi+=dt;
}
function updateCamera(dt) {
  const ball=state.ball.mesh.position;
  let targetPos,targetLook;
  if(state.cameraMode===1){
    targetPos=new THREE.Vector3(0,47,105);targetLook=new THREE.Vector3(0,0,0);
  } else if(state.cameraMode===2){
    targetPos=new THREE.Vector3(0,128,.1);targetLook=new THREE.Vector3(0,0,0);
  } else {
    targetPos=new THREE.Vector3(ball.x*.19,79,112);targetLook=new THREE.Vector3(ball.x*.12,0,ball.z*.12);
  }
  state.camera.position.lerp(targetPos,Math.min(1,dt*2.4));
  const currentLook=new THREE.Vector3();state.camera.getWorldDirection(currentLook);
  const lookPoint=state.camera.position.clone().add(currentLook.multiplyScalar(40));
  lookPoint.lerp(targetLook,Math.min(1,dt*2.5));
  state.camera.lookAt(targetLook);
}

function updatePerformance(dt){if(!state.performance)state.performance={frames:0,elapsed:0,fps:0,slow:0};const p=state.performance;p.frames++;p.elapsed+=dt;if(p.elapsed>=.6){p.fps=Math.round(p.frames/p.elapsed);p.frames=0;p.elapsed=0;$('fpsValue').textContent=p.fps+' FPS';$('fpsValue').classList.toggle('fps-low',p.fps<25);if(p.fps<24)p.slow++;else p.slow=Math.max(0,p.slow-1);if(p.slow>=3&&state.renderer){const ratio=Math.max(.65,state.renderer.getPixelRatio()-.12);if(ratio<state.renderer.getPixelRatio()){state.renderer.setPixelRatio(ratio);state.renderer.setSize(innerWidth,innerHeight,false);showToast('FPS MODE: GRAPHICS ZIMEPUNGUZWA');}p.slow=0;}else if(p.fps>=52&&state.renderer&&(navigator.deviceMemory||4)>3){const ratio=Math.min(Math.min(devicePixelRatio||1,1.45),state.renderer.getPixelRatio()+.04);if(ratio>state.renderer.getPixelRatio()){state.renderer.setPixelRatio(ratio);state.renderer.setSize(innerWidth,innerHeight,false);}}}}
function loop(now) {
  state.raf=requestAnimationFrame(loop);
  const rawDt=Math.max(0,(now-state.lastFrame)/1000);const dt=Math.min(.045,rawDt);state.lastFrame=now;updatePerformance(rawDt);
  updateGame(dt);
  if(state.renderer&&state.scene&&state.camera){
    updateCamera(dt);
    state.renderer.render(state.scene,state.camera);
  }
}
function changePlayer() {
  const near=nearestPlayer(0,state.ball.mesh.position);
  state.active=near.index>=0?near.index:(state.active+1)%11;
  showToast('Mchezaji: '+(state.active+1),900);
}
function setJoystick(e) {
  const el=$('stick'),r=el.getBoundingClientRect();
  const x=(e.clientX-r.left-r.width/2)/(r.width/2);
  const y=(e.clientY-r.top-r.height/2)/(r.height/2);
  const len=Math.hypot(x,y),scale=len>1?1/len:1;
  state.joystick.x=x*scale;state.joystick.y=y*scale;
  $('stickKnob').style.transform='translate('+ (state.joystick.x*25)+'px,'+(state.joystick.y*25)+'px)';
}
function bindControls() {
  const stick=$('stick');
  stick.addEventListener('pointerdown',e=>{stick.setPointerCapture(e.pointerId);setJoystick(e);});
  stick.addEventListener('pointermove',e=>{if(e.buttons)setJoystick(e);});
  const reset=()=>{state.joystick.x=0;state.joystick.y=0;$('stickKnob').style.transform='translate(0,0)';};
  stick.addEventListener('pointerup',reset);stick.addEventListener('pointercancel',reset);
  $('passBtn').addEventListener('click',attemptPass);
  $('shootBtn').addEventListener('click',attemptShot);
  $('crossBtn').addEventListener('click',attemptCross);
  $('switchBtn').addEventListener('click',changePlayer);
  $('tackleBtn').addEventListener('click',attemptTackle);
  $('sprintBtn').addEventListener('pointerdown',()=>state.sprint=true);
  $('sprintBtn').addEventListener('pointerup',()=>state.sprint=false);
  $('sprintBtn').addEventListener('pointercancel',()=>state.sprint=false);
  $('restartBtn').addEventListener('click',takeRestart);
  $('pauseBtn').addEventListener('click',()=>{if(state.ended){showMenu();return;}setPause(!state.paused);});
  $('resumeBtn').addEventListener('click',()=>{if(state.ended)return;setPause(false);});
  $('menuBtn').addEventListener('click',showMenu);
  $('cameraBtn').addEventListener('click',()=>{state.cameraMode=(state.cameraMode+1)%3;showToast(['CAMERA YA MECHI','CAMERA YA CHINI','CAMERA YA JUU'][state.cameraMode],1100);});
  $('zoomBtn').addEventListener('click',()=>{state.camera.fov=state.camera.fov<=39?47:state.camera.fov-2;state.camera.updateProjectionMatrix();});
  document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
  $('playBtn').addEventListener('click',startMatch);
  $('leagueBtn').addEventListener('click',openLeague);
  $('closeLeagueBtn').addEventListener('click',closeLeague);
  $('homeTeam').addEventListener('change',()=>{if(state.mode==='league')renderTable();if(state.mode==='career'){state.career.club=Number($('homeTeam').value);saveCareer();renderCareer();}});
  $('careerClub').addEventListener('change',()=>{state.career.club=Number($('careerClub').value);saveCareer();renderCareer();$('homeTeam').value=String(state.career.club);$('awayTeam').value=String(careerOpponent());});
  $('careerResetBtn').addEventListener('click',()=>{if(confirm('Una uhakika unataka kuanza upya Career Mode?')){state.career=freshCareer();saveCareer();renderCareer();showToast('CAREER MPYA IMEANZISHWA');}});
  $('langBtn').addEventListener('click',()=>{state.language=state.language==='sw'?'en':'sw';$('langBtn').textContent=state.language==='sw'?'SW / EN':'EN / SW';showToast(state.language==='sw'?'Lugha: Kiswahili':'Language: English');});
  window.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='a')state.joystick.x=-1;
    if(e.key==='ArrowRight'||e.key==='d')state.joystick.x=1;
    if(e.key==='ArrowUp'||e.key==='w')state.joystick.y=-1;
    if(e.key==='ArrowDown'||e.key==='s')state.joystick.y=1;
    if(e.key==='Shift')state.sprint=true;
    if(e.key===' '){e.preventDefault();attemptShot();}
    if(e.key==='e')attemptPass();
    if(e.key==='q')changePlayer();
    if(e.key==='Escape')setPause(!state.paused);
  });
  window.addEventListener('keyup',e=>{
    if(['ArrowLeft','ArrowRight','a','d'].includes(e.key))state.joystick.x=0;
    if(['ArrowUp','ArrowDown','w','s'].includes(e.key))state.joystick.y=0;
    if(e.key==='Shift')state.sprint=false;
  });
}
function init() {
  populateTeams();
  state.leagueRound=storageRead('tayode-football-round',0);
  setMode('friendly');
  bindControls();
  try{
    bootEngine();
    window.__TAYODE_FOOTBALL_READY=true;
    const ambientCamera=new THREE.PerspectiveCamera(43,window.innerWidth/window.innerHeight,.1,360);
    state.camera=ambientCamera;state.camera.position.set(0,88,112);state.camera.lookAt(0,0,0);
    state.ball.mesh.position.set(0,.35,0);
    state.lastFrame=performance.now();
    state.raf=requestAnimationFrame(loop);
  }catch(error){
    window.__TAYODE_FOOTBALL_READY=false;
    $('webglWarning').classList.remove('hidden');
    console.error('TAYODE WebGL initialisation failed',error);
  }
}
document.addEventListener('DOMContentLoaded',init);
