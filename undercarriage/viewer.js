import * as THREE from '../wing-root/vendor/three.module.js';
import { OrbitControls } from '../wing-root/vendor/OrbitControls.js';
import {loadAirframe} from '../eight-wing/airframe.js';
import {catalogGeometry} from './mesh-components.js';
import {withFrontStrutSlides} from './front-strut-slides.js?v=internal-seat-slides-1';
import {elementInputs} from './element-inputs.js?v=internal-seat-slides-1';
import {parseControlValue,formatControlValue,rangeStep} from './control-values.js';
import {createPoseRig,readPose,storageKey,zeroPose,withZeroReference} from './pose.js?v=internal-seat-slides-1';
import {withFrontBracketLift} from './front-bracket-lift.js?v=internal-seat-slides-1';
import {withFrontAftBraces} from './front-aft-braces.js?v=internal-seat-slides-1';
import {withFrontDiagonalActuators} from './front-diagonal-actuators.js?v=internal-seat-slides-1';
import {withFrontSlidingBars} from './front-sliding-bars.js?v=internal-seat-slides-1';
import {withRearLegSplay} from './rear-leg-splay.js?v=internal-seat-slides-1';
import {withRearSparUnits} from './rear-spar-units.js?v=internal-seat-slides-1';
import {narrowKickPlate} from './kick-plate.js?v=internal-seat-slides-1';
import {createCargoDropMotion} from './cargo-drop.js?v=internal-seat-slides-1';
import {createLandingGearMotion} from './landing-gear.js?v=internal-seat-slides-1';
import {createRampMotion} from './ramp.js?v=internal-seat-slides-1';
import {splitRampHull,flangeReferenceDegrees} from './ramp-hull.js?v=internal-seat-slides-1';

// Separate manual posing page. Nothing here imports or changes the flight,
// wing-stow, carriage, airflow, or animation code.
const $=s=>document.querySelector(s),canvas=$('#viewport'),host=$('#scene');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xf0f3f6);
scene.add(new THREE.HemisphereLight(0xffffff,0x718599,2.7));
const light=new THREE.DirectionalLight(0xffffff,2.4);light.position.set(6,12,-10);scene.add(light);
// Soft studio reflections keep the imported metallic airframe materials legible.
const studio=new THREE.Scene();studio.background=new THREE.Color(0xc2c9ca);
studio.add(new THREE.Mesh(new THREE.BoxGeometry(40,28,40),new THREE.MeshBasicMaterial({color:0xa6b2b8,side:THREE.BackSide})));
for(const [at,size,color] of [[[0,10,0],[18,.1,22],0xffffff],[[-12,4,0],[.1,12,20],0xdce9f1],[[12,4,0],[.1,12,20],0xffeedb]]){const card=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshBasicMaterial({color}));card.position.set(...at);studio.add(card);}
const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(studio,.04).texture;pmrem.dispose();studio.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
const camera=new THREE.PerspectiveCamera(34,1,.01,150);
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.screenSpacePanning=true;controls.minDistance=.08;controls.maxDistance=100;
canvas.style.cursor='grab';
controls.addEventListener('start',()=>{canvas.style.cursor='grabbing';});
controls.addEventListener('end',()=>{canvas.style.cursor='grab';});
const meshes=[],markers=[],body=new THREE.Group(),root=new THREE.Group();scene.add(root,body);
let rig,rampMotion,gearMotion,cargoMotion,landedPose,rampAnimation=null,gearAnimation=null,cargoAnimation=null,storageAvailable=true;
const sliderInputs=new Map(),valueInputs=new Map(),rows=new Map();
let report,panelPairs=[],assembly='all',view='oblique',selected=null,isolated=null;
const palette={Fuz:0x889aa5,nose_gear_R:0x809eaa,nose_gear_L:0x9aadb4,Back_Gear:0xb0a48d,apparel:0x9dac98};
const componentColor=c=>c.displayColor?Number.parseInt(c.displayColor.slice(1),16):palette[c.object];
const airframeStyleKey='undercarriage.airframe-style.v1';
const wireMaterial=new THREE.MeshBasicMaterial({color:0x526b80,wireframe:true,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
function applyAirframeStyle(){
  const meshMode=$('#airframe-style').value==='mesh';
  body.traverse(object=>{if(!object.isMesh)return;object.userData.skinnedMaterial??=object.material;object.material=meshMode?wireMaterial:object.userData.skinnedMaterial;});
}
const directions={oblique:new THREE.Vector3(1,.3,-.6),side:new THREE.Vector3(1,0,0),front:new THREE.Vector3(0,0,-1),below:new THREE.Vector3(.25,-1,.2)};
function resize(){const r=host.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(host);resize();
function groupOf(name){return name==='Fuz'||name.startsWith('nose')?'front':name==='Back_Gear'?'rear':'ramp';}
function applicable(j){return assembly==='all'||j.group===assembly||(assembly==='ramp'&&j.group==='anchors');}
function visibleComponent(c){return assembly==='all'||(c.studyGroup??groupOf(c.object))===assembly||(assembly==='rear'&&c.object==='apparel'&&c.component>=11&&c.component<=18);}
function frame(items){
  const box=new THREE.Box3();for(const item of items){item.updateWorldMatrix(true,false);box.expandByObject(item);}
  if(box.isEmpty())return;
  const target=box.getCenter(new THREE.Vector3()),direction=directions[view].clone().normalize();
  const right=new THREE.Vector3().crossVectors(camera.up,direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right);
  const tanV=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),tanH=tanV*Math.max(camera.aspect,.01);
  let distance=.2;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const p=new THREE.Vector3(x,y,z).sub(target),depth=p.dot(direction);
    distance=Math.max(distance,depth+Math.abs(p.dot(right))/tanH,depth+Math.abs(p.dot(up))/tanV);
  }
  controls.target.copy(target);camera.position.copy(target).addScaledVector(direction,distance*1.12);controls.update();
}
function fit(){frame([...meshes.filter(m=>m.visible),...(body.visible&&assembly==='all'?[body]:[])]);}
function sync(){
  if(!report)return;
  const pair=selected?rig.controls.find(p=>p.id===selected.id||p.mirrorId===selected.id):null;
  const moving=new Set(pair?[pair.id,pair.mirrorId].filter(Boolean):[]);
  if(pair)for(const j of report.joints){let id=j.id;while(id!=='airframe'){if(moving.has(id)){moving.add(j.id);break;}id=report.joints.find(p=>p.id===id)?.manualControl.parent??report.fixedFrames?.find(p=>p.id===id)?.parent??'airframe';}}
  for(const mesh of meshes){
    mesh.visible=visibleComponent(mesh.userData.component);
    const c=mesh.userData.component;
    const match=isolated?c===isolated:moving.has(c.motionOwner);
    mesh.material.color.setHex(componentColor(c));
    mesh.material.emissive.setHex(match?componentColor(c):0);mesh.material.emissiveIntensity=match ? .18 : 0;
    mesh.material.opacity=(isolated||selected)&&!match ? .28 : 1;
    mesh.material.transparent=mesh.material.opacity<1;
    mesh.material.depthWrite=mesh.material.opacity===1;
  }
  body.visible=$('#body').checked;
  for(const marker of markers)marker.visible=$('#markers').checked&&applicable(marker.userData.joint);
  for(const pair of rig.controls){const j=pair.joint,row=rows.get(pair.id);if(row){const active=selected?.id===pair.id||selected?.id===pair.mirrorId;row.hidden=!applicable(j);row.classList.toggle('selected',active);row.querySelector('button').setAttribute('aria-pressed',active?'true':'false');}}
}
function select(j){
  selected=j;isolated=null;$('#component').value='';
  const text=document.createElement('div'),title=document.createElement('h2');title.textContent=`${j.id} · ${j.label}`;text.append(title);
  const current=rig.nodes.get(j.id).getWorldPosition(new THREE.Vector3()).toArray();
  for(const line of [`Control: ${rig.values[j.id].toFixed(j.manualControl.kind==='prismatic'?3:1)} ${j.manualControl.unit} · ${j.manualControl.axisSource} axis`,`Status: ${j.status.replaceAll('_',' ')}`,`Center (m): ${current.map(x=>x.toFixed(3)).join(', ')}`,`Axis at rest: ${j.manualControl.axis.map(x=>x.toFixed(4)).join(', ')}${j.manualControl.axisSource==='provisional'?' (provisional)':''}`,`Parts: ${j.components.map(c=>`${c.object} / ${c.component}`).join('; ')}`,j.notes]){const p=document.createElement('p');p.textContent=line;text.append(p);}
  const button=document.createElement('button');button.textContent='Inspect this location';button.onclick=()=>{
    const at=rig.nodes.get(j.id).getWorldPosition(new THREE.Vector3());controls.target.copy(at);camera.position.copy(at).addScaledVector(directions[view].clone().normalize(),2.3);controls.update();
  };
  const release=document.createElement('button');release.textContent='Release focus';release.onclick=()=>{
    selected=null;isolated=null;$('#component').value='';
    $('#details').textContent='Select a marker or catalog entry to inspect its center, axis, source component and confidence.';
    release.blur();sync();
  };
  const actions=document.createElement('div');actions.className='selection-actions';actions.append(button,release);
  text.append(actions);$('#details').replaceChildren(text);sync();
}
function geometry(part,indices=part.indices){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(part.normals,3));if(part.uv){g.setAttribute('uv',new THREE.Float32BufferAttribute(part.uv,2));g.setAttribute('uv1',g.attributes.uv);}g.setIndex(indices);return g;}
function addSlider(pair){
  const j=pair.joint,control=j.manualControl,row=document.createElement('div');row.className='joint-row';row.dataset.joint=j.id;row.style.setProperty('--joint-color',j.displayColor);
  const button=document.createElement('button');button.className='joint-label';button.dataset.id=j.id;button.textContent=`${pair.mirrorId?`${j.id} / ${pair.mirrorId}`:j.id} · ${pair.label}`;button.onclick=()=>select(j);
  const line=document.createElement('div');line.className='slider-row';
  const input=document.createElement('input');input.type='range';input.min=control.min;input.max=control.max;input.step=control.step;input.id=`pose-${j.id}`;
  input.setAttribute('aria-label',`${pair.mirrorId?`${j.id} / ${pair.mirrorId}`:j.id} ${pair.label} (${control.unit})`);
  const valueBox=document.createElement('div');valueBox.className='value-box';
  const value=document.createElement('input');value.type='text';value.inputMode='decimal';value.className='pose-value';value.id=`value-${j.id}`;
  value.setAttribute('aria-label',`Value for ${pair.mirrorId?`${j.id} / ${pair.mirrorId}`:j.id} (${control.unit})`);
  value.title=`${control.min} to ${control.max} ${control.unit}`;value.autocomplete='off';value.spellcheck=false;
  const unit=document.createElement('span');unit.className='value-unit';unit.textContent=control.unit==='m'?'m':'°';unit.setAttribute('aria-hidden','true');valueBox.append(value,unit);
  let editStart=0;
  const applyValue=number=>{rig.setValue(j.id,number);select(j);saveSettings();};
  const finishEdit=()=>{const number=parseControlValue(value.value);if(number!==null)applyValue(number);value.setCustomValidity('');value.removeAttribute('aria-invalid');value.value=formatControlValue(rig.values[j.id],control.kind);};
  value.addEventListener('focus',()=>{editStart=rig.values[j.id];value.value=String(editStart);value.select();});
  value.addEventListener('input',()=>{const number=parseControlValue(value.value);if(number===null){value.setAttribute('aria-invalid','true');value.setCustomValidity('Enter a finite number.');return;}value.setCustomValidity('');value.removeAttribute('aria-invalid');applyValue(number);});
  value.addEventListener('blur',finishEdit);
  value.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();value.blur();}
    else if(event.key==='Escape'){event.preventDefault();value.value=String(editStart);applyValue(editStart);value.blur();}
    else if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();const next=rig.values[j.id]+(event.key==='ArrowUp'?1:-1)*control.step;applyValue(next);value.value=String(rig.values[j.id]);}
  });
  const reset=document.createElement('button');reset.type='button';reset.className='reset-joint';reset.textContent='Reset';reset.title='Reset to zero';
  reset.setAttribute('aria-label',`Reset ${pair.mirrorId?`${j.id} / ${pair.mirrorId}`:j.id} to zero`);
  reset.onclick=()=>{rig.setValue(j.id,0);if(selected)select(selected);saveSettings();};
  line.append(input,valueBox,reset);row.append(button,line);
  if(pair.mirrorId||control.axisSource==='provisional'||control.coupling||j.status==='hardware_pin'){
    const note=document.createElement('p');note.className='joint-note';note.textContent=control.coupling==='rear-ramp-slide'?'Carries B-R01 / B-L01 forward parallel to ramp · linked R/L':control.coupling?'Shared U-carriage · linked R/L · aft +Z':control.axisSource==='provisional'?(j.visualAssembly==='B-07'?'Proposed splay axis · existing clevis center':j.visualAssembly==='F-10'?'Horizontal bracket lift axis · transverse':'Provisional transverse axis · manual fit'):j.status==='hardware_pin'?'Hardware pin · motion assignment provisional':`Mirrored L/R · left = ${pair.factor<0?'−':''}right`;row.append(note);
  }
  input.addEventListener('input',()=>{const raw=Number(input.value),next=input.step==='any'?control.min+Math.round((raw-control.min)/control.step)*control.step:raw;applyValue(next);});
  input.addEventListener('keydown',event=>{if(input.step==='any'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();applyValue(rig.values[j.id]+(['ArrowLeft','ArrowDown'].includes(event.key)?-1:1)*control.step);}});
  rows.set(j.id,row);sliderInputs.set(j.id,input);valueInputs.set(j.id,value);$('#pose-controls').append(row);
}
function renderSettings(){
  for(const pair of panelPairs){
    const j=pair.joint,value=rig.values[j.id],input=sliderInputs.get(j.id),field=valueInputs.get(j.id);
    input.step=rangeStep(value,j.manualControl);input.value=String(value);
    if(document.activeElement!==field)field.value=formatControlValue(value,j.manualControl.kind);
  }
  $('#pose-json').value=JSON.stringify(rig.snapshot(),null,2);
  $('#toggle-ramp').textContent='Raise/lower ramp';
  if(!storageAvailable)$('#save-status').textContent='Browser storage unavailable. Use Copy settings to keep this pose.';
}
function saveSettings(){
  renderSettings();
  if(storageAvailable){try{localStorage.setItem(storageKey,$('#pose-json').value);$('#save-status').textContent='Saved in this browser. Tell me when the settings are ready.';}catch{storageAvailable=false;$('#save-status').textContent='Browser storage unavailable. Use Copy settings to keep this pose.';}}
}
async function init(){
  const responses=await Promise.all([fetch('../eight-wing/catalog/undercarriage.json'),fetch('../meshes/eight-wing/airframe.json'),fetch('./poses/zero-base.json'),fetch('./poses/flight.json'),fetch('./poses/cargo-drop.json')]);
  if(responses.some(r=>!r.ok))throw new Error('Local mesh or catalog is missing. See catalog notes for the preparation command.');
  const [catalog,data,baseline,flight,cargo]=await Promise.all(responses.map(r=>r.json()));report=withZeroReference(withFrontBracketLift(withFrontAftBraces(withFrontDiagonalActuators(withFrontSlidingBars(withRearLegSplay(withRearSparUnits(catalog)))))),baseline,'ramp-down-base-3');report=withFrontStrutSlides(report,data);
  landedPose=zeroPose(report);
  if(!landedPose)throw new Error('Landed pose does not match the local catalog.');
  gearMotion=createLandingGearMotion(report,flight);cargoMotion=createCargoDropMotion(report,flight,cargo,gearMotion);
  rampMotion=createRampMotion(report);landedPose=rampMotion.landedPose;
  root.scale.setScalar(report.frame.metresPerLocalUnit);body.scale.copy(root.scale);
  rig=createPoseRig(report);rig.apply(zeroPose(report));root.add(rig.group);
  try{const text=localStorage.getItem(storageKey),saved=readPose(report,text);if(saved&&JSON.parse(text)?.zeroReference===report.poseRig.zeroReference)rig.apply(saved);}catch{storageAvailable=false;}
  let loaded=0;
  const reference=await loadAirframe(),referenceMaterials=reference.authoredWing.materials;
  reference.group.traverse(o=>o.geometry?.dispose());reference.authoredWing.group.traverse(o=>o.geometry?.dispose());
  for(const part of data.parts){
    const specs=report.components.filter(c=>c.object===part.name);
    if(!specs.length||part.name==='Fuz'&&part.material!=='fuz'){
      body.add(new THREE.Mesh(geometry(part),referenceMaterials[part.material]));
      continue;
    }
    const {entries,remaining}=catalogGeometry(part,specs);
    for(const {spec,indices} of entries){
      let renderPart=part,renderIndices=indices,renderSpec=spec;
      if(part.name==='apparel'&&spec.component===0){
        const split=splitRampHull(part,spec.triangleIndices);
        renderPart=split.ramp;renderIndices=split.ramp.indices;
        renderSpec={...spec,role:'true recessed ramp hull',vertexCount:split.ramp.positions.length/3,
          boundsLocal:split.ramp.bounds,boundsM:split.ramp.bounds.map(p=>p.map(v=>v*report.frame.metresPerLocalUnit))};
        // Rejoined flanges can meet the authored fuselage at coplanar seams.
        // Bias only their depth, leaving all geometry and poses untouched.
        const flangeMaterial=referenceMaterials[part.material].clone();
        flangeMaterial.side=THREE.FrontSide;flangeMaterial.polygonOffset=true;
        flangeMaterial.polygonOffsetFactor=-1;flangeMaterial.polygonOffsetUnits=-2;
        // Fragment-written logarithmic depth needs its own small seam bias.
        // This affects depth only; vertices, UVs and articulation stay intact.
        flangeMaterial.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <logdepthbuf_fragment>',`#include <logdepthbuf_fragment>
#if defined(USE_LOGDEPTHBUF) && defined(USE_LOGDEPTHBUF_EXT)
  gl_FragDepthEXT = max(0.0, gl_FragDepthEXT - 0.000002);
#endif`);
        };
        flangeMaterial.customProgramCacheKey=()=>'ramp-flange-depth-v2';
        const flange=new THREE.Mesh(geometry(split.flanges),flangeMaterial);
        flange.name='Fixed airframe enclosing flanges';
        const h=report.joints.find(j=>j.id==='H-01'),at=new THREE.Vector3(...h.centerLocal);
        flange.quaternion.setFromAxisAngle(new THREE.Vector3(...h.manualControl.axis).normalize(),THREE.MathUtils.degToRad(flangeReferenceDegrees));
        flange.position.copy(at).sub(at.clone().applyQuaternion(flange.quaternion));
        body.add(flange);
      }
      if(part.name==='apparel'&&spec.component===41){
        const narrowed=narrowKickPlate(part,indices,report.joints.find(j=>j.id==='H-02').centerLocal);
        renderPart=narrowed.part;renderSpec={...spec,boundsLocal:renderPart.bounds,boundsM:renderPart.bounds.map(p=>p.map(v=>v*report.frame.metresPerLocalUnit))};
      }
      const mesh=new THREE.Mesh(geometry(renderPart,renderIndices),new THREE.MeshStandardMaterial({color:componentColor(renderSpec),roughness:.65,metalness:.2,
        // Opposing cut caps coincide at closure; cull their backs so only one
        // face can render at the seam instead of fighting for the same depth.
        side:part.name==='apparel'&&spec.component===0?THREE.FrontSide:THREE.DoubleSide}));
      if(part.name==='apparel'&&spec.component===41)mesh.geometry.computeVertexNormals();
      mesh.geometry.boundingBox=new THREE.Box3(new THREE.Vector3(...renderSpec.boundsLocal[0]),new THREE.Vector3(...renderSpec.boundsLocal[1]));
      mesh.userData.component=renderSpec;rig.attach(mesh,renderSpec);meshes.push(mesh);loaded++;
      const option=document.createElement('option');option.value=`${part.name}/${spec.component}`;option.textContent=`${part.name} / ${spec.component} · ${renderSpec.role}`;$('#component').append(option);
    }
    if(remaining.length)body.add(new THREE.Mesh(geometry(part,remaining),referenceMaterials[part.material]));
  }
  if(loaded!==report.components.length)throw new Error(`Loaded ${loaded} of ${report.components.length} components; regenerate catalog.`);
  for(const j of report.joints){
    const marker=new THREE.Group();marker.userData.joint=j;
    const material=new THREE.MeshBasicMaterial({color:j.displayColor,depthTest:false});
    const dot=new THREE.Mesh(new THREE.SphereGeometry(.024,12,8),material);dot.userData.joint=j;dot.renderOrder=10;marker.add(dot);
    if(j.manualControl.axis){const axis=new THREE.Vector3(...j.manualControl.axis).multiplyScalar(.22);const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([axis.clone().negate(),axis]),(j.manualControl.axisSource==='provisional'?new THREE.LineDashedMaterial({color:j.displayColor,depthTest:false,dashSize:.035,gapSize:.025}):new THREE.LineBasicMaterial({color:j.displayColor,depthTest:false})));line.computeLineDistances();line.renderOrder=9;marker.add(line);}
    rig.nodes.get(j.id).add(marker);markers.push(marker);

  }
  panelPairs=elementInputs(report);
  for(const pair of panelPairs)addSlider(pair);
  const floor=Math.min(...report.components.map(c=>c.boundsM[0][1]));
  const grid=new THREE.GridHelper(30,30,0xa4b0bc,0xd3dbe2);grid.position.y=floor;scene.add(grid);
  $('#status').textContent=`${meshes.length} components · ${panelPairs.length} controls · Drag to orbit · Right / Shift-drag to pan · Scroll to zoom`;
  rig.apply(rig.values);applyAirframeStyle();sync();renderSettings();fit();
  $('#toggle-ramp').disabled=false;$('#landed-pose').disabled=false;$('#ramp-down-pose').disabled=false;
  $('#ramp-status').textContent='Parked zero pose · ramp motion independent of landing gear.';
}
$('#assembly').onchange=e=>{assembly=e.target.value;selected=null;isolated=null;$('#component').value='';$('#details').textContent='Select a catalog entry or mesh component.';sync();fit();};
for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>{view=button.dataset.view;fit();};
try{const savedStyle=localStorage.getItem(airframeStyleKey);if(['mesh','skinned'].includes(savedStyle))$('#airframe-style').value=savedStyle;}catch{}
$('#airframe-style').onchange=()=>{applyAirframeStyle();try{localStorage.setItem(airframeStyleKey,$('#airframe-style').value);}catch{}};
$('#fit').onclick=fit;$('#body').onchange=sync;$('#markers').onchange=sync;
$('#component').onchange=e=>{
  selected=null;isolated=meshes.map(m=>m.userData.component).find(c=>`${c.object}/${c.component}`===e.target.value)||null;
  if(isolated&&!visibleComponent(isolated)){assembly='all';$('#assembly').value='all';}
  if(isolated){const c=isolated;$('#details').textContent=`${c.object} / ${c.component}: ${c.role}. ${c.vertexCount} vertices. Bounds (m): ${c.boundsM.map(p=>p.map(x=>x.toFixed(3)).join(', ')).join(' → ')}`;}
  else $('#details').textContent='Select a catalog entry or mesh component.';sync();
};
$('#fit-component').onclick=()=>{if(isolated)frame(meshes.filter(m=>m.userData.component===isolated&&m.visible));};
const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
canvas.onpointerdown=e=>{down=[e.clientX,e.clientY];};
canvas.onpointerup=e=>{
  const start=down;down=null;
  if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;
  const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(markers.filter(m=>m.visible).map(m=>m.children[0]),false)[0];if(hit)select(hit.object.userData.joint);
};
canvas.addEventListener('pointercancel',()=>{down=null;});
window.addEventListener('blur',()=>{down=null;});
$('#copy-pose').onclick=async()=>{saveSettings();try{await navigator.clipboard.writeText($('#pose-json').value);$('#save-status').textContent='Settings copied.';}catch{$('#pose-json').focus();$('#pose-json').select();$('#save-status').textContent='Settings selected. Copy to keep this pose.';}};
$('#reset-pose').onclick=()=>{if(!rig)return;rig.apply(zeroPose(report));if(selected)select(selected);saveSettings();};
function lockPoseControls(locked){
  for(const element of document.querySelectorAll('#pose-controls input,#pose-controls button,#reset-pose,#landed-pose,#ramp-down-pose,#toggle-ramp,#toggle-gear,#toggle-cargo'))element.disabled=locked;
}
$('#landed-pose').onclick=()=>{if(!rig||rampAnimation||gearAnimation||cargoAnimation)return;rig.apply(landedPose);if(selected)select(selected);saveSettings();$('#ramp-status').textContent='Landed pose restored.';};
$('#ramp-down-pose').onclick=()=>{if(!rig||rampAnimation||gearAnimation||cargoAnimation)return;rig.apply(zeroPose(report));if(selected)select(selected);saveSettings();$('#ramp-status').textContent='Ramp down · parked landing gear unchanged.';};
$('#toggle-ramp').onclick=()=>{
  if(!rampMotion||rampAnimation||gearAnimation||cargoAnimation)return;
  const lower=Math.abs(rig.values['H-01'])>.001||Math.abs(rig.values['H-02'])>.001;
  try{
    const transition=rampMotion.createTransition(rig.values,lower);
    rampAnimation={...transition,start:performance.now(),lower};lockPoseControls(true);
    $('#ramp-status').textContent=lower?'Lowering ramp, kick plate and anchor spikes…':'Raising ramp, kick plate and anchor spikes…';
  }catch(error){$('#ramp-status').textContent=error.message;}
};
$('#toggle-gear').onclick=()=>{
  if(!gearMotion||rampAnimation||gearAnimation||cargoAnimation)return;
  const stow=!gearMotion.isStowed(rig.values);
  gearAnimation={...gearMotion.createTransition(rig.values,stow),start:performance.now()};
  lockPoseControls(true);$('#gear-status').textContent=stow?'Stowing landing gear…':'Unstowing landing gear…';
};
$('#toggle-cargo').onclick=()=>{
  if(!cargoMotion||rampAnimation||gearAnimation||cargoAnimation)return;
  const drop=!cargoMotion.isOpen(rig.values);
  cargoAnimation={...cargoMotion.createTransition(rig.values,drop),start:performance.now()};
  lockPoseControls(true);$('#cargo-status').textContent=drop?'Preparing cargo drop…':'Closing cargo ramp…';
};
init().catch(error=>{$('#status').textContent=error.message;console.error(error);});
function render(){
  requestAnimationFrame(render);
  if(rampAnimation){
    const elapsed=performance.now()-rampAnimation.start;
    rig.apply(rampAnimation.at(elapsed));renderSettings();
    if(elapsed>=rampAnimation.duration){
      const lower=rampAnimation.lower;rampAnimation=null;lockPoseControls(false);
      if(selected)select(selected);saveSettings();
      $('#ramp-status').textContent=lower?'Ramp lowered · parked landing gear unchanged.':'Ramp raised · parked landing gear unchanged.';
    }
  }
  if(gearAnimation){
    const elapsed=performance.now()-gearAnimation.start;
    rig.apply(gearAnimation.at(elapsed));renderSettings();
    if(elapsed>=gearAnimation.duration){
      const stowed=gearAnimation.stow;gearAnimation=null;lockPoseControls(false);
      if(selected)select(selected);saveSettings();
      $('#gear-status').textContent=stowed?'Landing gear stowed.':'Landing gear unstowed · parked stance.';
    }
  }
  if(cargoAnimation){
    const elapsed=performance.now()-cargoAnimation.start;
    rig.apply(cargoAnimation.at(elapsed));renderSettings();
    if(elapsed>=cargoAnimation.duration){
      const drop=cargoAnimation.drop;cargoAnimation=null;lockPoseControls(false);
      if(selected)select(selected);saveSettings();
      $('#cargo-status').textContent=drop?'Cargo-drop pose · gear stowed, ramp open.':'Cargo ramp closed · gear stowed.';
    }
  }
  controls.update();renderer.render(scene,camera);
}render();
