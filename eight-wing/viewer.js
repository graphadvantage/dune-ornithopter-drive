import * as THREE from '../wing-root/vendor/three.module.js';
import { OrbitControls } from '../wing-root/vendor/OrbitControls.js';
import { loadAirframe } from './airframe.js?v=socket-concentric-1';
import { createEightWings } from './assembly.js?v=socket-concentric-1';

const $=s=>document.querySelector(s),canvas=$('#viewport'),sceneElement=$('#scene');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xf1f0eb);
const camera=new THREE.PerspectiveCamera(34,1,.03,300);
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.09;
controls.screenSpacePanning=true;controls.minDistance=.25;controls.maxDistance=150;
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
const grid=new THREE.GridHelper(50,100,0xbac5b6,0xd1d8ca);grid.position.y=-2;grid.material.transparent=true;grid.material.opacity=.35;scene.add(grid);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.ShadowMaterial({color:0x475240,opacity:.15}));
ground.rotation.x=-Math.PI/2;ground.position.y=-2.01;ground.receiveShadow=true;scene.add(ground);
let assembly=null,airframe=null,vehicle=null,progress=0,animation=null,currentView='assembly',ready=false,userNavigated=false;
const clay=new THREE.MeshStandardMaterial({color:0xabb6b2,metalness:.12,roughness:.58});

function resize(){const r=canvas.getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();if(ready&&!userNavigated)frameView(currentView);}
new ResizeObserver(resize).observe(sceneElement);resize();
function frameView(name){
  if(!vehicle)return;
  vehicle.updateMatrixWorld(true);
  let box=new THREE.Box3().setFromObject(vehicle);
  if(name==='root')box=new THREE.Box3(new THREE.Vector3(.1,-.6,-1.6),new THREE.Vector3(3.1,2.3,1.6));
  const center=box.getCenter(new THREE.Vector3());
  const direction=new THREE.Vector3(...({assembly:[1.15,1.3,-1.8],top:[0,1,.0001],front:[0,.08,-1],side:[1,.12,.02],root:[1.6,.7,-1.5]}[name])).normalize();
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
  $('#view-name').textContent={assembly:'EIGHT WINGS / GROUND REST',top:'PLANFORM / TOP VIEW',front:'FRONT / TWO LEVELS',side:'SIDE / ORIGINAL GEAR & RAMP',root:'CONCENTRIC ROOTS / SOCKET CANT'}[name];
}
controls.addEventListener('start',()=>{userNavigated=true;});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>frameView(b.dataset.view)));
$('#fit').addEventListener('click',()=>frameView('assembly'));
function setProgress(value){
  if(!assembly)return;
  progress=THREE.MathUtils.clamp(value,0,1);const pose=assembly.setProgress(progress);
  $('#fold').value=progress*100;$('#fold-value').textContent=`Joint ${pose.foldDeg.toFixed(0)}° · Ball ${pose.ballDeg.toFixed(0)}°`;
  $('#pose-state').textContent=progress<.001?'DEPLOYED':progress>.999?'STOWED':'PARTIAL FOLD';
  $('#fold-action span').textContent=progress>.5?'Unstow wings':'Stow wings';
}
$('#fold').addEventListener('input',event=>{animation=null;setProgress(Number(event.target.value)/100);});
$('#fold-action').addEventListener('click',()=>{animation={from:progress,to:progress>.5?0:1,start:performance.now()};});
$('#grid').addEventListener('change',e=>{grid.visible=e.target.checked;});
$('#clay').addEventListener('change',e=>{
  vehicle?.traverse(o=>{if(!o.isMesh)return;o.material=e.target.checked?clay:o.userData.surface;});
});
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
  vehicle=new THREE.Group();vehicle.name='EW-01 ornithopter';vehicle.add(airframe.group,assembly.group);scene.add(vehicle);
  const floor=new THREE.Box3().setFromObject(airframe.group).min.y;
  ground.position.y=floor-.015;grid.position.y=floor-.01;
  vehicle.traverse(o=>{if(o.isMesh)o.userData.surface=o.material;});
  $('#body-length').textContent=airframe.metadata.airframeLength.toFixed(2);$('#wing-area').textContent=(assembly.compiled.area*8).toFixed(2);
  const report=await fetch('./clearance.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Missing clearance report');return r.json();});
  $('#clearance').textContent=report.clearance.status==='overlap'
    ?`Concentric root seating. The previous fold sequence needs adjustment: ${report.clearance.firstOverlap.label} overlap near ${(report.clearance.firstOverlap.progress*100).toFixed(0)}% stow.`
    :`${report.clearance.steps.toLocaleString()} fold positions checked, including surface checks where part bounds overlap.`;
  ready=true;setProgress(0);resize();frameView('assembly');$('#loading').hidden=true;
} catch(error){$('#loading').textContent=error.message;console.error(error);}
renderer.setAnimationLoop(time=>{
  if(animation){const t=Math.min(1,(time-animation.start)/3000),ease=t*t*(3-2*t);setProgress(animation.from+(animation.to-animation.from)*ease);if(t===1)animation=null;}
  controls.update();renderer.render(scene,camera);
});
