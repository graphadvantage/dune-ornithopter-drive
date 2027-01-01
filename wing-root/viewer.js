import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { createWingAssembly } from './model.js';
import { stowPose, ventLimitDeg } from './structure.js';

const $ = selector => document.querySelector(selector);
const canvas = $('#viewport'), workspace = $('#workspace');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf1f0eb);
const camera = new THREE.PerspectiveCamera(32, 1, 0.015, 150);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.09;
controls.minDistance = 0.13; controls.maxDistance = 55; controls.maxPolarAngle = Math.PI * 0.96;
controls.screenSpacePanning = true; controls.zoomSpeed = 0.8; controls.panSpeed = 0.75;
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

// Local studio reflection cards: no HDR, CDN, fonts or network dependency.
const studio = new THREE.Scene(); studio.background = new THREE.Color(0xbfc7cb);
const studioRoom = new THREE.Mesh(new THREE.BoxGeometry(24, 18, 24), new THREE.MeshBasicMaterial({ color: 0xadb6bc, side: THREE.BackSide })); studio.add(studioRoom);
for (const [position, size, color] of [ [[0,7,0],[8,.1,13],0xffffff], [[-7,3,0],[.1,7,12],0xbacfe3], [[6,2,2],[.1,6,10],0xfff6e8], [[0,2,-9],[12,5,.1],0xffffff] ]) {
  const card = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color }));card.position.set(...position);studio.add(card);
}
const pmrem = new THREE.PMREMGenerator(renderer), environment = pmrem.fromScene(studio, 0.035);
scene.environment = environment.texture;pmrem.dispose();
scene.add(new THREE.HemisphereLight(0xdce9f0, 0xb4afa0, 2.3));
const key = new THREE.DirectionalLight(0xfff6e7, 3.8);key.position.set(0,7,5);key.castShadow=true;
key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=-12;key.shadow.camera.right=12;key.shadow.camera.top=12;key.shadow.camera.bottom=-12;
key.shadow.camera.near=.1;key.shadow.camera.far=30;key.shadow.normalBias=.015;key.shadow.bias=-.0001;key.shadow.radius=3;scene.add(key);
const fill = new THREE.DirectionalLight(0xc0d6e7, 1.7);fill.position.set(-5,3,-5);scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 1.3);rim.position.set(8,2,-3);scene.add(rim);
const model = createWingAssembly();scene.add(model.group);
const carbonBounds=model.group.getObjectByName('Carbon blade shell with open outer trailing edge').geometry.boundingBox;
$('#carbon-length').textContent=(carbonBounds.max.x-carbonBounds.min.x).toFixed(2);
$('#wing-area').textContent=model.area.planformM2.toFixed(3);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(70,70),new THREE.ShadowMaterial({color:0x465040,opacity:.16}));
ground.rotation.x=-Math.PI/2;ground.position.y=-1.05;ground.receiveShadow=true;scene.add(ground);
const grid = new THREE.GridHelper(40,80,0xc1c8bb,0xd6d9cf);grid.position.set(4,-1.052,0);grid.material.transparent=true;grid.material.opacity=.32;scene.add(grid);
const viewNames={assembly:'COMPLETE WING / 10.00 M',root:'ROOT CONNECTION',joint:'CLEVIS & FOLDING PIN',tip:'SLOTTED WINGTIP',vent:'PIVOTING TIP VENTS',top:'PLANFORM / TOP VIEW'};
let currentView='root', fold=0, foldAnimation=null, cameraAnimation=null, width=1, height=1, viewWidth=1;
let viewReady=false, userNavigated=false;
const worldPoint=new THREE.Vector3(), projected=new THREE.Vector3();
const annotationSpecs=[
  {id:'ball',label:'Drive ball',detail:'Inside the cowl, see X-ray',views:['root'],side:'left',dy:-60},
  {id:'socket',label:'Root cowl',detail:'Rides on the ball',views:['root'],side:'left',dy:95},
  {id:'pin',label:'Wing joint',detail:'Aluminum / titanium',views:['root','joint'],side:'left',dy:-78},
  {id:'arm',label:'Wing root',detail:'Aluminum / titanium',views:['root'],dy:-75},
  {id:'socket',label:'Metal root assembly',detail:'Aluminum / titanium',views:['assembly','top'],side:'left',dy:-55},
  {id:'blade',label:'Wing',detail:'Carbon fiber',views:['assembly','top'],dy:-55},
  {id:'slot',label:'Open trailing-edge slot',detail:'Carbon fiber blade / edge rail',views:['tip','assembly','top'],dy:75},
  {id:'valve',label:'Bleed shut-off valve',detail:'Closes as the joint folds',views:['joint'],dy:82},
  {id:'innerVent',label:'Inner vent',detail:'Follows the straight edge',views:['vent'],side:'left',dy:0},
  {id:'vent',label:'Outer vent',detail:'Follows the tapered edge',views:['vent','tip'],dy:0},
  {id:'tip',label:'Closed tip bridge',detail:'Carbon fiber',views:['tip'],dy:-60}
];
for (const a of annotationSpecs){const el=document.createElement('div');el.className=`annotation${a.side==='left'?' left':''}`;
  el.innerHTML=`<i class="annotation-line"></i><span><strong>${a.label}</strong><small>${a.detail}</small></span>`;$('#annotations').append(el);a.element=el;}

function resize() {
  const previousAspect=camera.aspect;
  const rect=canvas.getBoundingClientRect();width=Math.max(1,rect.width);height=Math.max(1,rect.height);
  const mobile=window.matchMedia('(max-width:700px)').matches;
  viewWidth=mobile?width:Math.max(250,$('.inspector').getBoundingClientRect().left-16);
  renderer.setSize(width,height,false);camera.aspect=viewWidth/height;camera.updateProjectionMatrix();
  if(viewReady&&!userNavigated&&Math.abs(camera.aspect-previousAspect)>.001)frameView(currentView,true);
}
new ResizeObserver(resize).observe(canvas);window.addEventListener('resize',resize);resize();

function transformedBox(min,max,parent=model.group){parent.updateWorldMatrix(true,false);return new THREE.Box3(new THREE.Vector3(...min),new THREE.Vector3(...max)).applyMatrix4(parent.matrixWorld);}
function viewBounds(name){
  if(name==='root')return transformedBox([-1.16,-.42,-.43],[2.0,.42,.43]);
  if(name==='joint')return transformedBox([-.48,-.18,-.17],[.55,.19,.21]);
  if(name==='vent')return transformedBox([8.0,-.1,.02],[9.0,.1,.42],model.wing);
  if(name==='tip')return transformedBox([8.25,-.05,-.105],[10.03,.05,.36],model.wing);
  return new THREE.Box3().setFromObject(model.group);
}
function frameView(name,immediate=false){
  userNavigated=false;
  model.group.updateMatrixWorld(true);
  const bounds=viewBounds(name),center=bounds.getCenter(new THREE.Vector3());
  const direction=new THREE.Vector3(...(name==='top'?[0,1,.0001]:name==='vent'?[.95,.8,1.5]:name==='tip'?[.24,1.55,1.55]:name==='assembly'?[.3,1.8,2.8]:[1.1,.8,1.9])).normalize();
  const right=new THREE.Vector3().crossVectors(camera.up,direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right).normalize();
  const tan=Math.tan(THREE.MathUtils.degToRad(camera.fov)/2),tanH=tan*camera.aspect;
  let distance=0;
  for(let i=0;i<8;i++){const p=new THREE.Vector3(i&1?bounds.max.x:bounds.min.x,i&2?bounds.max.y:bounds.min.y,i&4?bounds.max.z:bounds.min.z).sub(center);
    distance=Math.max(distance,p.dot(direction)+Math.abs(p.dot(right))/tanH,p.dot(direction)+Math.abs(p.dot(up))/tan);}
  distance*=name==='joint'?1.46:name==='root'?1.34:1.28;
  const position=center.clone().addScaledVector(direction,distance);
  if(immediate){camera.position.copy(position);controls.target.copy(center);camera.lookAt(center);controls.update();}
  else cameraAnimation={started:performance.now(),from:camera.position.clone(),to:position,targetFrom:controls.target.clone(),targetTo:center};
  currentView=name;$('#view-name').textContent=viewNames[name];
  document.querySelectorAll('[data-view]').forEach(b=>{const selected=b.dataset.view===name;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});
}
controls.addEventListener('start',()=>{cameraAnimation=null;userNavigated=true;});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>frameView(b.dataset.view)));
$('#fit').addEventListener('click',()=>frameView('assembly'));

function setFold(value){
  fold=THREE.MathUtils.clamp(Number(value),0,100);const pose=stowPose(fold/100);model.setPose(pose.foldDeg);model.setBall(pose.ballDeg);
  $('#fold').value=fold;$('#fold-value').value=`Joint ${Math.round(pose.foldDeg)}° · Ball ${Math.round(pose.ballDeg)}°`;
  $('#pose-state').textContent=fold<.1?'DEPLOYED':fold>99.9?'STOWED':'PARTIAL FOLD';
  $('#fold-action span').textContent=fold>50?'Unstow wing':'Stow wing';
  const open=Math.round(model.bleed*100);$('#bleed-state').textContent=open>=100?'Open':open?`${open}% open`:'Closed';
}
function setVent(value){
  model.setVent(Number(value));const degrees=Math.round(model.vent);
  $('#vent').value=degrees;$('#vent-value').value=`${Math.abs(degrees)}°`;
  $('#vent-state').textContent=degrees?`EXHAUST ${degrees>0?'UP':'DOWN'}`:'STRAIGHT AFT';
}
$('#vent').min=-ventLimitDeg;$('#vent').max=ventLimitDeg;
$('#vent').addEventListener('input',e=>setVent(e.target.value));
$('#exhaust').addEventListener('change',e=>model.setExhaust(e.target.checked));
$('#fold').addEventListener('input',e=>{foldAnimation=null;setFold(e.target.value);});
$('#fold-action').addEventListener('click',()=>{foldAnimation={started:performance.now(),from:fold,to:fold>50?0:100};});
document.querySelectorAll('[data-material]').forEach(b=>b.addEventListener('click',()=>{
  model.setMaterial(b.dataset.material);document.querySelectorAll('[data-material]').forEach(other=>{const selected=other===b;other.classList.toggle('selected',selected);other.setAttribute('aria-pressed',String(selected));});
}));
$('#edges').addEventListener('change',e=>model.setEdges(e.target.checked));$('#grid').addEventListener('change',e=>grid.visible=e.target.checked);
$('#fullscreen').addEventListener('click',async()=>{
  if(document.fullscreenElement){await document.exitFullscreen?.();return;}
  if(workspace.requestFullscreen)await workspace.requestFullscreen();
  else workspace.classList.toggle('expanded');
});
document.addEventListener('fullscreenchange',()=>$('#fullscreen').setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Enter fullscreen'));

const filenames=['08a01f3d66','126e069204','2326d8d1f0','3b761979c5','3cb0ce295d','457b590097','5b13211f62','5bf4341d0b','6b4c10dc62','c0ede6de28','c27090aa16','caa56f5f26','cc21b41447','da2e53417f','f8e6802269'];
const referenceNames=['Underside / deployed wings','Front elevation / root pairs','Side elevation / raised wings','Front three-quarter view','Rear three-quarter view','Wireframe / underside','Root context / cockpit side','Rear elevation / blade roots','Front three-quarter / full airframe','Flight / feathered blade context','Wireframe / folded wings','Wireframe / root attachment','Top / root transition and tip rails','Wireframe / full planform','Root underside / exposed clevis'];
const references=[{src:'../reference-images/wing-root.png',title:'Wing-root assembly'},{src:'../reference-images/wing-root-closeup.png',title:'Wing-root clevis and ribbed arm'},{src:'../reference-images/wing-tip-closeup.png',title:'Wingtip / open trailing-edge slot'},
  ...filenames.map((id,i)=>({src:`../reference-images/ornithopter-futuristic-helicopter-with-two-propellers-3d-model-${id}.${id==='6b4c10dc62'?'webp':'jpg'}`,title:referenceNames[i]}))];
// The images are kept out of the repository, so a fresh clone has none to show.
const firstReference=$('.reference-thumbs img'),hideReferences=()=>{$('.reference-section').hidden=true;};
if(firstReference.complete&&!firstReference.naturalWidth)hideReferences();else firstReference.addEventListener('error',hideReferences);
const dialog=$('#reference-dialog');let referenceIndex=0;
function showReference(index){referenceIndex=(index+references.length)%references.length;const reference=references[referenceIndex];
  $('#reference-image').src=reference.src;$('#reference-image').alt=reference.title;$('#reference-title').textContent=reference.title;
  $('#reference-counter').textContent=`${referenceIndex+1} / ${references.length}`;
  $('#reference-list').querySelectorAll('button').forEach((b,i)=>b.classList.toggle('selected',i===referenceIndex));
  if(!dialog.open)dialog.showModal();
}
references.forEach((r,i)=>{const b=document.createElement('button');b.title=r.title;b.setAttribute('aria-label',r.title);const image=new Image();image.src=r.src;image.alt=r.title;image.loading='lazy';b.append(image);b.addEventListener('click',()=>showReference(i));$('#reference-list').append(b);});
document.querySelectorAll('[data-reference]').forEach(b=>b.addEventListener('click',()=>showReference(Number(b.dataset.reference))));
$('#all-references').addEventListener('click',()=>showReference(0));$('#reference-close').addEventListener('click',()=>dialog.close());
$('#reference-previous').addEventListener('click',()=>showReference(referenceIndex-1));$('#reference-next').addEventListener('click',()=>showReference(referenceIndex+1));
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')showReference(referenceIndex-1);if(e.key==='ArrowRight')showReference(referenceIndex+1);});

function updateAnnotations(){
  for(const a of annotationSpecs){const anchor=model.anchors[a.id];worldPoint.copy(anchor.point);anchor.parent.localToWorld(worldPoint);projected.copy(worldPoint).project(camera);
    const x=(projected.x*.5+.5)*viewWidth,y=(-projected.y*.5+.5)*height;
    const enabled=$('#labels').checked&&a.views.includes(currentView)&&projected.z<1&&projected.z>-1&&x>30&&x<viewWidth-60&&y>155&&y<height-80;
    const annotationWidth=a.element.offsetWidth;
    const left=a.side==='left'?x>annotationWidth+18:x+annotationWidth>viewWidth-18;
    a.element.classList.toggle('left',left);
    a.element.style.opacity=enabled?'1':'0';a.element.style.left=`${x}px`;a.element.style.top=`${y+a.dy}px`;
  }
  const depth=camera.position.distanceTo(controls.target),metresPerPixel=2*depth*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/height;
  const ideal=70*metresPerPixel,steps=[.01,.02,.05,.1,.2,.5,1,2,5,10,20],scale=steps.reduce((best,v)=>Math.abs(v-ideal)<Math.abs(best-ideal)?v:best,steps[0]);
  $('#scale-bar i').style.width=`${scale/metresPerPixel}px`;$('#scale-label').textContent=scale<1?`${scale*1000} mm`:`${scale} m`;
}
function ease(t){return t*t*(3-2*t);}
function tick(now){
  if(foldAnimation){const t=Math.min(1,(now-foldAnimation.started)/3000);setFold(THREE.MathUtils.lerp(foldAnimation.from,foldAnimation.to,ease(t)));if(t===1)foldAnimation=null;}
  if(cameraAnimation){const t=Math.min(1,(now-cameraAnimation.started)/650),s=ease(t);camera.position.lerpVectors(cameraAnimation.from,cameraAnimation.to,s);controls.target.lerpVectors(cameraAnimation.targetFrom,cameraAnimation.targetTo,s);if(t===1)cameraAnimation=null;}
  controls.update();model.updateExhaust(now/1000);model.group.updateMatrixWorld(true);updateAnnotations();
  renderer.setViewport(0,0,width,height);renderer.clear();renderer.setViewport(0,0,viewWidth,height);renderer.render(scene,camera);
  requestAnimationFrame(tick);
}
setFold(0);requestAnimationFrame(()=>{resize();frameView('root',true);viewReady=true;$('#loading').remove();requestAnimationFrame(tick);});
// Narrow diagnostic surface for geometry and interaction checks, without altering the simulator.
window.wingRootStudy={model,scene,camera,controls,renderer,setFold,setVent,frameView,get state(){return{fold,currentView,span:model.dimensions.span};}};
