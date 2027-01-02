import * as THREE from '../wing-root/vendor/three.module.js';
import { OrbitControls } from '../wing-root/vendor/OrbitControls.js';
import { loadAirframe } from './airframe.js?v=user-stow-preset-26';
import { createEightWings } from './assembly.js?v=user-stow-preset-26';
import { createComparison } from './comparison.js?v=user-stow-preset-26';
import { createWr02Aircraft } from './wr02-aircraft.js?v=user-stow-preset-26';
import { stowStops,stowPhases,stowPreset } from './stow-path.js';
import { sceneCalibration } from './scene-scale.js?v=user-stow-preset-26';

import { createOverridePanel } from './override-panel.js';
import { pairKey } from './pair-overrides.js';

const $=s=>document.querySelector(s),canvas=$('#viewport'),sceneElement=$('#scene');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xf1f0eb);
const camera=new THREE.PerspectiveCamera(34,1,.03,600);
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.09;
controls.screenSpacePanning=true;controls.minDistance=.25;controls.maxDistance=300;
controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN};
controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};
const studio=new THREE.Scene();studio.background=new THREE.Color(0xc2c9ca);
studio.add(new THREE.Mesh(new THREE.BoxGeometry(40,28,40),new THREE.MeshBasicMaterial({color:0xa6b2b8,side:THREE.BackSide})));
for(const [at,size,color] of [[[0,10,0],[18,.1,22],0xffffff],[[-12,4,0],[.1,12,20],0xdce9f1],[[12,4,0],[.1,12,20],0xffeedb],[[0,5,-14],[22,8,.1],0xffffff]]){
  const card=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshBasicMaterial({color}));card.position.set(...at);studio.add(card);
}
const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(studio,.04).texture;pmrem.dispose();
scene.add(new THREE.HemisphereLight(0xe6eff7,0xb0a99a,2));
const key=new THREE.DirectionalLight(0xfff4e3,3.2);key.position.set(-7,15,-6);key.castShadow=true;
Object.assign(key.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:.1,far:60});key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.015;scene.add(key);
const fill=new THREE.DirectionalLight(0xc2daee,1.8);fill.position.set(10,6,8);scene.add(fill);
const grid=new THREE.GridHelper(160,160,0xbac5b6,0xd1d8ca);grid.position.y=-2;grid.material.transparent=true;grid.material.opacity=.35;scene.add(grid);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(160,160),new THREE.ShadowMaterial({color:0x475240,opacity:.15}));
ground.rotation.x=-Math.PI/2;ground.position.y=-2.01;ground.receiveShadow=true;scene.add(ground);
let assembly=null,airframe=null,vehicle=null,comparison=null,wr02Aircraft=null,calibration=null,content=null,progress=0,animation=null,currentView='assembly',ready=false,userNavigated=false;
let overridePanel=null,automaticClearanceText='Checking saved clearance report…';
const clay=new THREE.MeshStandardMaterial({color:0xabb6b2,metalness:.12,roughness:.58});

function resize(){const r=canvas.getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();if(ready&&!userNavigated)frameView(currentView);}
new ResizeObserver(resize).observe(sceneElement);resize();
function frameView(name){
  if(!vehicle)return;
  content.updateMatrixWorld(true);
  let box=new THREE.Box3().setFromObject(vehicle);
  if(wr02Aircraft)box.union(wr02Aircraft.bounds());
  if(name==='wr02'&&wr02Aircraft)box=wr02Aircraft.bounds();
  if(name==='assembly'&&comparison?.group.visible)box.union(comparison.bounds());
  if(name==='compare'&&comparison){comparison.group.visible=true;$('#comparison').checked=true;box=comparison.bounds();}
  if(name==='root')box=new THREE.Box3(new THREE.Vector3(.1,-.6,-1.6),new THREE.Vector3(3.1,2.3,1.6)).applyMatrix4(content.matrixWorld);
  const center=box.getCenter(new THREE.Vector3());
  const direction=new THREE.Vector3(...({assembly:[1.15,1.3,-1.8],top:[0,1,.0001],front:[0,.08,-1],side:[1,.12,.02],root:[1.6,.7,-1.5],compare:[.05,1.8,1],wr02:[1.15,1.3,-1.8]}[name])).normalize();
  const right=new THREE.Vector3().crossVectors(camera.up,direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right).normalize();
  const tan=Math.tan(camera.fov*Math.PI/360);let distance=0;
  for(let i=0;i<8;i++){
    const p=new THREE.Vector3(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).sub(center);
    distance=Math.max(distance,p.dot(direction)+Math.abs(p.dot(right))/(tan*camera.aspect),p.dot(direction)+Math.abs(p.dot(up))/tan);
  }
  // Leave room above the assembly for the title and view buttons.
  camera.position.copy(center).addScaledVector(direction,distance*1.18);controls.target.copy(center);camera.lookAt(center);controls.update();
  currentView=name;userNavigated=false;
  document.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===name;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));});
  $('#view-name').textContent={assembly:'EIGHT WINGS / GROUND REST',top:'PLANFORM / TOP VIEW',front:'FRONT / TWO LEVELS',side:'SIDE / ORIGINAL GEAR & RAMP',root:'CONCENTRIC ROOTS / SOCKET CANT',compare:'AUTHORED OBJ / WR-01 / WR-02 · TRUE SCALE',wr02:'EW-02 / EIGHT WR-02 WINGS · GROUND REST'}[name];
}
controls.addEventListener('start',()=>{userNavigated=true;});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>frameView(b.dataset.view)));
$('#fit').addEventListener('click',()=>frameView('assembly'));
function setProgress(value){
  if(!assembly)return;
  progress=THREE.MathUtils.clamp(value,0,1);const overrides=overridePanel?.rotations()||null,pose=assembly.setProgress(progress,overrides);wr02Aircraft?.assembly.setProgress(progress,overrides);
  $('#fold').value=progress*100;$('#fold-value').textContent=`Joint ${pose.foldDeg.toFixed(0)}° · Ball ${pose.ballDeg.toFixed(0)}°`;
  $('#pose-state').textContent=progress<.001?'DEPLOYED':progress>.999?'STOWED':'PARTIAL FOLD';
  $('#fold-action span').textContent=progress>.5?'Unstow wings':'Stow wings';
  overridePanel?.sync(Object.fromEntries(assembly.wings.filter(w=>w.mount.side===1).map(w=>[pairKey(w.mount),w.pose.rotationDeg])));
  $('#clearance').textContent=overridePanel?.enabled?'Manual pair rotations are active. The saved automatic-path clearance does not apply to these overrides.':automaticClearanceText;
}
$('#fold').addEventListener('input',event=>{animation=null;setProgress(Number(event.target.value)/100);overridePanel?.save();});
$('#fold-action').addEventListener('click',()=>{overridePanel?.useAutomatic();animation={from:progress,to:progress>.5?0:1,start:performance.now()};});
$('#grid').addEventListener('change',e=>{grid.visible=e.target.checked;});
$('#clay').addEventListener('change',e=>{
  vehicle?.traverse(o=>{if(!o.isMesh)return;o.material=e.target.checked?clay:o.userData.surface;});
  comparison?.group.traverse(o=>{if(!o.isMesh)return;o.material=e.target.checked?clay:o.userData.surface;});
  wr02Aircraft?.group.traverse(o=>{if(!o.isMesh)return;o.material=e.target.checked?clay:o.userData.surface;});
});
$('#comparison').addEventListener('change',e=>{if(comparison)comparison.group.visible=e.target.checked;if(!e.target.checked&&currentView==='compare')frameView('assembly');});
$('#compare-action').addEventListener('click',()=>frameView('compare'));
function syncFullscreen(){
  const full=Boolean(document.fullscreenElement)||sceneElement.classList.contains('expanded');$('#fullscreen').setAttribute('aria-label',full?'Exit fullscreen':'Enter fullscreen');
  $('#fullscreen path').setAttribute('d',full?'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5':'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5');resize();
}
$('#fullscreen').addEventListener('click',async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(sceneElement.classList.contains('expanded'))sceneElement.classList.remove('expanded');
  else {
    // Embedded browsers / iOS can deny native fullscreen. Still let the CAD
    // occupy the entire available browser area, with the same collapse button.
    try{await sceneElement.requestFullscreen();}catch{sceneElement.classList.add('expanded');}
  }
  syncFullscreen();
});
document.addEventListener('fullscreenchange',syncFullscreen);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&sceneElement.classList.contains('expanded')){sceneElement.classList.remove('expanded');syncFullscreen();}});
try {
  airframe=await loadAirframe();assembly=createEightWings(airframe.metadata);
  calibration=sceneCalibration(airframe.metadata.airframeLength);
  content=new THREE.Group();content.name='75 ft physical scene calibration';scene.add(content);
  vehicle=new THREE.Group();vehicle.name='EW-01 ornithopter';vehicle.add(airframe.group,assembly.group);content.add(vehicle);
  const floor=new THREE.Box3().setFromObject(airframe.group).min.y;
  comparison=createComparison(airframe.authoredWing,assembly.compiled,vehicle,floor,calibration);content.add(comparison.group);
  wr02Aircraft=createWr02Aircraft(airframe.group,airframe.metadata,assembly.compiled,comparison,calibration,floor-.015/calibration.metresPerUnit);content.add(wr02Aircraft.group);
  content.scale.setScalar(calibration.metresPerUnit);content.updateMatrixWorld(true);
  ground.position.y=calibration.length(floor)-.015;grid.position.y=calibration.length(floor)-.01;
  key.position.multiplyScalar(calibration.metresPerUnit);fill.position.multiplyScalar(calibration.metresPerUnit);
  for(const dimension of ['left','right','top','bottom','far'])key.shadow.camera[dimension]*=calibration.metresPerUnit;
  // Keep the light direction unchanged while covering both grounded aircraft.
  const fleetBounds=new THREE.Box3().setFromObject(vehicle).union(wr02Aircraft.bounds()),centre=fleetBounds.getCenter(new THREE.Vector3()),size=fleetBounds.getSize(new THREE.Vector3());
  key.target.position.copy(centre);scene.add(key.target);key.position.add(centre);
  const shadowHalf=Math.max(size.x,size.y,size.z)*.75+10;
  Object.assign(key.shadow.camera,{left:-shadowHalf,right:shadowHalf,top:shadowHalf,bottom:-shadowHalf,far:shadowHalf*3+key.position.distanceTo(centre)});
  key.shadow.camera.updateProjectionMatrix();
  vehicle.traverse(o=>{if(o.isMesh)o.userData.surface=o.material;});
  comparison.group.traverse(o=>{if(o.isMesh)o.userData.surface=o.material;});
  wr02Aircraft.group.traverse(o=>{if(o.isMesh)o.userData.surface=o.material;});
  $('#body-length').textContent=calibration.airframeLengthM.toFixed(2);$('#wing-area').textContent=calibration.area(assembly.compiled.area*8).toFixed(2);
  $('#wing-span').textContent=calibration.length(10).toFixed(2);
  $('#carbon-length').textContent=calibration.length(8.94).toFixed(2);
  $('#approved-carbon').textContent=calibration.length(8.94).toFixed(2);
  $('#wr02-carbon').textContent=calibration.length(comparison.wr02Dimensions.carbonLengthM).toFixed(2);
  $('#authored-span').textContent=calibration.length(airframe.authoredWing.metadata.ballToTipM).toFixed(2);
  $('#authored-width').textContent=calibration.length(airframe.authoredWing.metadata.bladeWidthM).toFixed(2);
  $('#wr02-span').textContent=calibration.length(comparison.wr02Dimensions.ballToTipM).toFixed(2);
  $('#wr02-width').textContent=calibration.length(comparison.wr02Dimensions.bladeWidthM).toFixed(2);
  $('#wing-size-footer').textContent=`${calibration.length(10).toFixed(2)} m WINGS · GRID 1 m`;
  $('#authored-carbon').textContent=calibration.length(airframe.authoredWing.metadata.carbonLengthM).toFixed(2);
  const [report,bladeReport]=await Promise.all([
    fetch('./stow-clearance.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Missing stow clearance report');return r.json();}),
    fetch('./blade-stow-clearance.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
  ]);
  const matches=r=>r&&JSON.stringify(r.rotations)===JSON.stringify(stowPreset.pairs)&&JSON.stringify(r.stops)===JSON.stringify(stowStops)&&JSON.stringify(r.phases)===JSON.stringify(stowPhases);
  const passes=r=>matches(r)&&['wr01','wr02'].every(name=>r.variants[name]?.status==='clear'&&r.variants[name]?.continuous);
  const clear=passes(report),bladeClear=passes(bladeReport);
  const upperAftContact=matches(report)&&Object.values(report.variants).some(v=>v.stageConflicts?.some(stage=>stage.pairs.some(label=>label.includes('upper aft/root vs airframe'))));
  automaticClearanceText=clear
    ?`Both wing sets: continuous stow / unstow clearance checked against the airframe and all other wings, with ${(report.marginM*1000).toFixed(1)} mm minimum clearance.`
    :bladeClear?`Wing-to-wing and ground paths pass. ${upperAftContact?'Cup/skin overlap is accepted for this airframe mesh.':'Full airframe clearance is not verified.'}`
    :'Clearance is not verified for the current saved stow preset.';
  overridePanel=createOverridePanel({mounts:assembly.wings.map(w=>w.mount),getProgress:()=>progress,onApply:()=>{animation=null;setProgress(progress);}});
  ready=true;setProgress(overridePanel.initialProgress);resize();frameView('assembly');$('#loading').hidden=true;
} catch(error){$('#loading').textContent=error.message;console.error(error);}
renderer.setAnimationLoop(time=>{
  if(animation){const t=Math.min(1,(time-animation.start)/3000);setProgress(animation.from+(animation.to-animation.from)*t);if(t===1){animation=null;overridePanel?.save();}}
  controls.update();renderer.render(scene,camera);
});
