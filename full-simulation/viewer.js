import * as THREE from '../wing-root/vendor/three.module.js';
import {OrbitControls} from '../wing-root/vendor/OrbitControls.js';
import {loadAssets} from './assets.js';
import {createAircraft} from './aircraft.js';
import {createWingFlight,jet} from './wing-flight.js?v=tail-vector-20';
import {createTailExhaust} from './tail-exhaust.js';
import {createBodyExhaust} from './body-exhaust.js';
import {DIVE_GLIDE_DEGREES} from './wing-fold.js?v=flying-stagger-1';
import {thrustOnAir,createThrustInset} from './thrust-vector.js?v=air-reaction-1';

const $=selector=>document.querySelector(selector),sceneElement=$('#scene'),canvas=$('#viewport');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
const scene=new THREE.Scene();scene.background=new THREE.Color(0xeef1f4);
scene.add(new THREE.HemisphereLight(0xe6eff7,0x9ca598,2.7));
for(const [color,intensity,position] of [[0xfff4e3,3.2,[-20,35,-25]],[0xc2daee,1.8,[25,15,20]]]){const light=new THREE.DirectionalLight(color,intensity);light.position.set(...position);scene.add(light);}
const studio=new THREE.Scene();studio.background=new THREE.Color(0xc2c9ca);
studio.add(new THREE.Mesh(new THREE.BoxGeometry(100,70,100),new THREE.MeshBasicMaterial({color:0xa6b2b8,side:THREE.BackSide})));
for(const [at,size,color] of [[[0,25,0],[45,.1,55],0xffffff],[[-30,10,0],[.1,30,50],0xdce9f1],[[30,10,0],[.1,30,50],0xffeedb]]){const card=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshBasicMaterial({color}));card.position.set(...at);studio.add(card);}
const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(studio,.04).texture;pmrem.dispose();studio.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
const camera=new THREE.PerspectiveCamera(34,1,.03,1200),controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.screenSpacePanning=true;controls.minDistance=.5;controls.maxDistance=500;
// Explicit release on cancellation/window blur, matching the undercarriage fix.
controls.addEventListener('start',()=>{canvas.style.cursor='grabbing';});controls.addEventListener('end',()=>{canvas.style.cursor='grab';});
const release=()=>{canvas.style.cursor='grab';for(const id of pointers)if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);pointers.clear();};
const pointers=new Set();canvas.addEventListener('pointerdown',event=>pointers.add(event.pointerId));window.addEventListener('pointerup',event=>pointers.delete(event.pointerId));window.addEventListener('pointercancel',release);window.addEventListener('blur',release);
let aircraft,flight,tailExhaust,bodyExhaust,thrustInset,point,wingAnimation=null,hardwareAnimation=null,phase=0,flowTime=0,tailTime=0,lastTime=null,lastUi=0,currentView='assembly';
let progress=0,foldLimit=90,wingMode='deployed',motionScale=1,playing=true,override=null,solvePending=true;
const grid=new THREE.GridHelper(120,120,0xa4b0bc,0xd3dbe2);scene.add(grid);
const number=id=>Number($(id).value),kg=value=>`${value.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})} kg`,signed=value=>`${value>=0?'+':''}${value.toFixed(1)}°`;
function resize(){const r=sceneElement.getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();}
new ResizeObserver(resize).observe(sceneElement);resize();
// Frame a complete stroke cycle only on explicit Fit/preset actions. Solver
// updates, gear/ramp transitions, stow and resizing never overwrite manual pan.
function frameView(view=currentView){
  if(!aircraft)return;aircraft.group.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(aircraft.gear.group);
  for(const f of flight.flights){
    const geometry=f.trace.geometry;geometry.computeBoundingBox();box.union(geometry.boundingBox.clone().applyMatrix4(f.trace.matrixWorld));
    f.wing.pin.traverse(mesh=>{if(mesh.isMesh&&mesh!==f.streams){mesh.geometry.computeBoundingBox();box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));}});
  }
  box.expandByScalar(1);const center=box.getCenter(new THREE.Vector3());
  const direction=new THREE.Vector3(...({assembly:[1.15,1.3,-1.8],top:[0,1,.0001],front:[0,.08,-1],side:[1,.12,.02],below:[.5,-1,-.3]}[view]??[1,1,-1])).normalize();
  const right=new THREE.Vector3().crossVectors(camera.up,direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right).normalize(),tan=Math.tan(camera.fov*Math.PI/360);let distance=0;
  for(let i=0;i<8;i++){const p=new THREE.Vector3(i&1?box.max.x:box.min.x,i&2?box.max.y:box.min.y,i&4?box.max.z:box.min.z).sub(center);distance=Math.max(distance,p.dot(direction)+Math.abs(p.dot(right))/(tan*camera.aspect),p.dot(direction)+Math.abs(p.dot(up))/tan);}
  camera.position.copy(center).addScaledVector(direction,distance*1.18);controls.target.copy(center);camera.lookAt(center);controls.update();currentView=view;
}
document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>frameView(button.dataset.view));$('#fit').onclick=()=>frameView();
function metric(label,value,title='',warn=false,detail=false){const row=document.createElement('div');row.className=`viewport-metric${detail?' is-detail':''}`;row.title=title;const name=document.createElement('span'),out=document.createElement('span');name.textContent=`${label}:`;out.textContent=value;out.className=`viewport-metric-value${warn?' is-overspeed':''}`;row.append(name,out);return row;}
function metrics(state,closed){
  const rows=[
    metric('Engine thrust',kg(point.engineThrustKg),'Total thrust from both turbofans: body jets, tip vents and tail nozzle. Reference model assumes engines supply the demand.'),
    metric('Body jet lift',kg(point.bodyLiftKg),'Upward part of the tilting body jets.'),
    metric('Jet tilt',point.bodyJetKg<100?'idle':`${Math.round(point.jetTiltDeg)||0}°`,'Body jet direction: 0° is straight up, positive tilts forward, negative holds the craft back.',false,true),
    metric('Wing lift',kg(point.wingLiftKg),'Lift from air flowing over all eight blown reference wings.',false,true),
    metric('Wing tip speed',`${state.tipSpeedMps.toFixed(1)} m/s`,'Speed of the displayed WR-02 wingtip through the air.',state.tipSpeedMps>340),
    metric('Blade load',`${Math.round(point.peakLoadFraction*100)}% of limit`,`10 m reference spar bending limit. Without vents: ${Math.round(point.unaidedLoadFraction*100)}%.`,point.peakLoadFraction>1),
    metric('Vents save',point.balancing?`${Math.round((point.unaidedLoadFraction-point.peakLoadFraction)*100)} points of load`:'off','Reduction in peak reference blade load.',false,true),
    metric('Root torque',`${Math.round(point.rootTorqueKnm)} kN·m`,`Reference root-drive torque; without vents: ${Math.round(point.unaidedRootTorqueKnm)} kN·m.`),
    metric('Tip flex',`${state.tipFlex.toFixed(2)} m`,'Reference deflection mapped onto the displayed wing.',false,true),
    metric('Balance point',point.balancePointMeters===null?'none':`${point.balancePointMeters.toFixed(1)} m`,'Reference distance from fold pin where flapping bending is zero; purple ring.')
  ];$('#viewport-metrics').replaceChildren(...rows);$('#viewport-metrics').hidden=closed;
  $('#analysis').replaceChildren(...rows.map(row=>row.cloneNode(true)),metric('Speed over ground',`${point.forwardSpeedMps.toFixed(1)} m/s`),metric('Climb rate',`${point.climbSpeedMps.toFixed(1)} m/s`),metric('Tail pitch moment',`${point.tail.pitchMomentKnm.toFixed(1)} kN·m`),metric('Tail yaw moment',`${point.tail.yawMomentKnm.toFixed(1)} kN·m`));
}
const svgNS='http://www.w3.org/2000/svg';
function svg(name,attributes){const node=document.createElementNS(svgNS,name);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);return node;}
function exhaustJet(parent,x,y,dx,dy,lane){const group=svg('g',{transform:`translate(${x} ${y})`});group.append(svg('line',{x1:0,y1:0,x2:dx,y2:dy,stroke:'#f97316','stroke-width':1.4,'stroke-linecap':'round',opacity:.4}));for(let i=0;i<4;i++){const puff=svg('circle',{r:1.5,class:'exhaust-puff'});puff.style.setProperty('--dx',`${dx}px`);puff.style.setProperty('--dy',`${dy}px`);puff.style.animationDelay=`${-(i/4+lane/12)*.9}s`;puff.style.animationPlayState=playing?'running':'paused';group.append(puff);}parent.append(group);}
function tailDiagram(){const parent=$('#tail-nozzles');parent.replaceChildren();const pitch=number('#tail-pitch')*Math.PI/180,yaw=number('#tail-yaw')*Math.PI/180,dx=48*Math.sin(yaw)*Math.cos(pitch),dy=-48*Math.sin(pitch);
  for(const [x,mirror] of [[56,1],[103,-1]]){parent.append(svg('rect',{x,y:21,width:27,height:18,rx:2,fill:'#0f172a'}));for(const at of [4.5,9,13.5,18,22.5])parent.append(svg('line',{x1:x+at,x2:x+at,y1:22,y2:38,stroke:'#64748b','stroke-width':1}));[[4.5,4.5],[13.5,0],[22.5,-4.5]].forEach(([at,rise],lane)=>exhaustJet(parent,x+at,30+mirror*rise,dx,dy,lane));}
  const turns=[];if(Math.abs(point.tail.pitchMomentKnm)>.5)turns.push(`${point.tail.pitchMomentKnm>0?'up':'down'} ${Math.round(Math.abs(point.tail.pitchMomentKnm))}`);if(Math.abs(point.tail.yawMomentKnm)>.5)turns.push(`${point.tail.yawMomentKnm>0?'right':'left'} ${Math.round(Math.abs(point.tail.yawMomentKnm))}`);$('#tail-caption').textContent=turns.length?`Nose ${turns.join(' · ')} kN·m`:'Tail centred';
}
function solve(){
  point=jet.solveJetWing(number('#forward'),number('#climb'),{frequencyHz:override,tipLimitMps:number('#tip-limit'),balancing:$('#balance').checked,tailPitchDeg:number('#tail-pitch'),tailYawDeg:number('#tail-yaw'),tailLimitDeg:Number($('#tail-pitch').max)});
  flight.setPoint(point);$('#frequency').value=point.frequencyHz;$('#frequency-value').textContent=`${point.frequencyHz.toFixed(2)} Hz`;$('#automatic').setAttribute('aria-pressed',String(override===null));
  for(const [id,value] of [['forward',point.forwardSpeedMps],['climb',point.climbSpeedMps]])$(`#${id}-value`).textContent=`${value.toFixed(1)} m/s`;
  $('#tip-limit-value').textContent=`${number('#tip-limit')} m/s`;
  for(const [id,pos,neg] of [['tail-pitch','up','down'],['tail-yaw','right','left']]){const value=number(`#${id}`);$(`#${id}-value`).textContent=value===0?'0°':`${Math.abs(value)}° ${value>0?pos:neg}`;}
  tailDiagram();solvePending=false;
}
for(const id of ['forward','climb','frequency','tip-limit','tail-pitch','tail-yaw','balance'])$(`#${id}`).addEventListener('input',()=>{
  if(id==='frequency')override=number('#frequency');else if(['forward','climb','tip-limit'].includes(id))override=null;
  if(['forward','climb'].includes(id)&&Math.abs(number(`#${id}`))<=.02)$(`#${id}`).value=0;solvePending=true;
});
document.querySelectorAll('[data-hover]').forEach(button=>button.onclick=()=>{$(`#${button.dataset.hover}`).value=0;override=null;solvePending=true;});$('#automatic').onclick=()=>{override=null;solvePending=true;};
$('#grid').onchange=()=>{grid.visible=$('#grid').checked;};
$('#show-thrust-vector').onchange=()=>{$('#thrust-inset').hidden=!$('#show-thrust-vector').checked;};
function syncPlay(){const disabled=progress>0||!!wingAnimation;$('#play').disabled=disabled;$('#play').setAttribute('aria-label',playing?'Pause animation':'Play animation');$('#play').title=playing?'Pause animation':'Play animation';$('#play-icon').setAttribute('d',playing?'M8 5v14M16 5v14':'M8 5l11 7-11 7Z');document.querySelectorAll('.exhaust-puff').forEach(p=>{p.style.animationPlayState=playing?'running':'paused';});}
$('#play').onclick=()=>{playing=!playing;syncPlay();};
function lockHardware(){const locked=!!hardwareAnimation;for(const id of ['toggle-gear','toggle-ramp','toggle-cargo'])$(`#${id}`).disabled=locked;}
function hardware(kind){if(!aircraft||hardwareAnimation)return;const values=aircraft.gear.rig.values;
  if(kind==='gear'){const stow=!aircraft.gearMotion.isStowed(values);hardwareAnimation={...aircraft.gearMotion.createTransition(values,stow),kind,message:stow?'Landing gear stowed.':'Landing gear unstowed · parked stance.'};}
  if(kind==='ramp'){const lower=Math.abs(values['H-01'])>.001||Math.abs(values['H-02'])>.001;hardwareAnimation={...aircraft.rampMotion.createTransition(values,lower),kind,message:lower?'Ramp lowered.':'Ramp raised.'};}
  if(kind==='cargo'){const drop=!aircraft.cargoMotion.isOpen(values);hardwareAnimation={...aircraft.cargoMotion.createTransition(values,drop),kind,message:drop?'Cargo-drop pose · gear stowed, ramp open.':'Cargo ramp closed · gear stowed.'};}
  hardwareAnimation.start=performance.now();lockHardware();$('#transition-status').textContent=`${kind==='gear'?'Landing gear':kind==='cargo'?'Cargo drop':'Ramp'} transition…`;
}
$('#toggle-gear').onclick=()=>hardware('gear');$('#toggle-ramp').onclick=()=>hardware('ramp');$('#toggle-cargo').onclick=()=>hardware('cargo');
function lockWingInputs(locked,mode){
  document.querySelectorAll('.slider-row input,#automatic,#balance,.hover-snap').forEach(input=>{
    const tailControl=input.id==='tail-pitch'||input.id==='tail-yaw';
    input.disabled=locked&&!(mode==='dive'&&tailControl);
  });
}
function changeWingMode(mode){
  if(!aircraft||wingAnimation)return;
  const folded=mode!=='deployed',targetLimit=mode==='dive'?DIVE_GLIDE_DEGREES:90;
  if(!folded){$('#forward').value=$('#climb').value=0;override=null;solvePending=true;phase=0;}
  if(progress===0&&folded)foldLimit=targetLimit;
  wingAnimation={stow:folded,mode,start:performance.now(),from:progress,fromScale:motionScale,fromLimit:foldLimit,targetLimit};
  $('#stow').checked=mode==='stowed';$('#dive-glide').checked=mode==='dive';
  $('#stow').disabled=$('#dive-glide').disabled=true;syncPlay();
  lockWingInputs(true,mode);
}
$('#stow').onchange=()=>changeWingMode($('#stow').checked?'stowed':'deployed');
$('#dive-glide').onchange=()=>changeWingMode($('#dive-glide').checked?'dive':'deployed');
function wingTransition(now){
  if(!wingAnimation)return;const a=wingAnimation,t=now-a.start,ease=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*(3-2*t);};
  if(a.stow){motionScale=a.fromScale*(1-ease(t/600));const p=THREE.MathUtils.clamp((t-600)/3000,0,1);progress=t<600?a.from:THREE.MathUtils.lerp(a.from,1,p);foldLimit=THREE.MathUtils.lerp(a.fromLimit,a.targetLimit,ease(p));}
  else{progress=THREE.MathUtils.lerp(a.from,0,THREE.MathUtils.clamp(t/3000,0,1));motionScale=ease((t-3000)/600);}
  if(t>=3600){progress=a.stow?1:0;foldLimit=a.stow?a.targetLimit:90;wingMode=a.mode;motionScale=a.stow?0:1;playing=!a.stow;
    wingAnimation=null;$('#stow').disabled=$('#dive-glide').disabled=false;$('#stow-label').textContent=a.mode==='stowed'?'Unstow wings':'Stow wings';lockWingInputs(a.stow,a.mode);syncPlay();
  }
}
$('#cad-view').onchange=()=>{if(!aircraft)return;const cutaway=$('#cad-view').value==='cutaway';aircraft.group.traverse(o=>{if(!o.isMesh)return;for(const material of Array.isArray(o.material)?o.material:[o.material]){material.userData.fullOpacity??={opacity:material.opacity,transparent:material.transparent,depthWrite:material.depthWrite};const saved=material.userData.fullOpacity;if(material.map){material.transparent=cutaway||saved.transparent;material.opacity=cutaway ? .24 : saved.opacity;material.depthWrite=cutaway?false:saved.depthWrite;material.needsUpdate=true;}}});if($('#cad-view').value==='top')frameView('top');};
function syncFullscreen(){const full=!!document.fullscreenElement||sceneElement.classList.contains('expanded');$('#fullscreen').setAttribute('aria-label',full?'Exit fullscreen':'Enter fullscreen');$('#fullscreen').title=full?'Exit fullscreen':'Enter fullscreen';$('#fullscreen-icon').setAttribute('d',full?'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5':'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5');resize();}
$('#fullscreen').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if(sceneElement.classList.contains('expanded'))sceneElement.classList.remove('expanded');else try{await sceneElement.requestFullscreen();}catch{sceneElement.classList.add('expanded');}syncFullscreen();};document.addEventListener('fullscreenchange',syncFullscreen);document.addEventListener('keydown',e=>{if(e.key==='Escape'){sceneElement.classList.remove('expanded');syncFullscreen();}});
try{
  const {reference,data,catalog,baseline,flight:flightPose,cargo}=await loadAssets(message=>{$('#loading').textContent=message;});
  aircraft=createAircraft(data,reference,catalog,baseline,flightPose,cargo);scene.add(aircraft.group);
  const parkedFloor=new THREE.Box3().setFromObject(aircraft.gear.group).min.y;
  aircraft.gear.rig.apply(aircraft.gearMotion.stowedPose);
  flight=createWingFlight(aircraft);tailExhaust=createTailExhaust(data,aircraft.calibration.metresPerUnit);bodyExhaust=createBodyExhaust(data,aircraft.calibration.metresPerUnit);aircraft.group.add(tailExhaust.mesh,bodyExhaust.mesh);solve();flight.update(phase);
  grid.position.y=parkedFloor;frameView();$('#loading').hidden=true;$('#stow').disabled=$('#dive-glide').disabled=false;syncPlay();lockHardware();
}catch(error){$('#loading').textContent=error.message;console.error(error);for(const button of document.querySelectorAll('button,input,select'))button.disabled=true;}
renderer.setAnimationLoop(now=>{
  const dt=lastTime===null?0:Math.min(.1,(now-lastTime)/1000);lastTime=now;
  if(aircraft&&flight){
    if(solvePending)solve();wingTransition(now);
    if(playing&&!wingAnimation&&progress===0){phase=(phase+dt*point.frequencyHz*Math.PI*2)%(Math.PI*2);flowTime+=dt;}
    if(playing||progress>0||wingAnimation)tailTime+=dt;
    tailExhaust.update(point.tail,{time:tailTime,show:$('#exhaust').checked});
    bodyExhaust.update(point,{time:tailTime,show:$('#exhaust').checked});
    if(hardwareAnimation){const elapsed=now-hardwareAnimation.start;aircraft.gear.rig.apply(hardwareAnimation.at(elapsed));if(elapsed>=hardwareAnimation.duration){$('#transition-status').textContent=hardwareAnimation.message;hardwareAnimation=null;lockHardware();}}
    const state=flight.update(phase,{progress,foldLimit,motionScale,showExhaust:$('#exhaust').checked,showTraces:$('#traces').checked,time:flowTime});
    if(now-lastUi>80){lastUi=now;const closed=progress>0||!!wingAnimation;$('#stroke').textContent=signed(state.stroke*180/Math.PI*motionScale);$('#pitch').textContent=signed(state.pitch*180/Math.PI*motionScale);$('#wing-state').textContent=wingAnimation?'Transition':wingMode==='dive'?'Dive/glide':progress===1?'Stowed':'Deployed';$('#thrust').textContent=kg(closed?0:point.dragKg/jet.jetCraft.wings);metrics(state,closed);
      const ventDeg=closed?0:state.ventRad*180/Math.PI;$('#vent-nozzle').setAttribute('transform',`translate(42 30) rotate(${ventDeg})`);$('#vent-caption').textContent=closed?'Vents closed':`Vents ${Math.abs(Math.round(ventDeg))}° ${Math.abs(ventDeg)<.5?'aft':ventDeg>0?'down':'up'}`;
      const puffs=$('#vent-puffs');if(!puffs.childElementCount)for(const [lane,offset] of [-3,0,3].entries())exhaustJet(puffs,7,offset*.6,20,offset,lane);puffs.style.display=closed?'none':'';
    }
  }
  controls.update();renderer.render(scene,camera);
  if(aircraft&&point&&$('#show-thrust-vector').checked){
    thrustInset??=createThrustInset($('#thrust-vector-canvas'),$('#thrust-vector-value'),$('#thrust-vector-components'));
    thrustInset.render(thrustOnAir(point,{tipJetsActive:progress===0&&!wingAnimation}),camera,aircraft.group);
  }
});
