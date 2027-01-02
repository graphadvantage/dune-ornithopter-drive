import * as THREE from '../wing-root/vendor/three.module.js';
import * as jet from '../jet-wing-simulator/jet-wing.js?v=tail-vector-20';
import {applyWingFold} from './wing-fold.js?v=flying-stagger-1';
import {flyingWingRotation} from './flying-pose.js?v=flying-stagger-1';
import {rootMount,bladeEnd} from '../wing-root/structure.js';
const refRadius=bladeEnd+rootMount.pinReach;
export {jet};
// Keep the jet simulator's physical tip excursion on the longer WR-02 blade.
// This adapter changes visualization angles, never the reference force solver.
export function wingSample(point,phase,radiusM){
  const amplitude=Math.asin(THREE.MathUtils.clamp(Math.sin(point.strokeAmpRad)*refRadius/radiusM,-1,1));
  const state=jet.sampleJetWing(point,phase),ratio=amplitude/(point.strokeAmpRad||1);
  const stroke=state.stroke*ratio,sweep=state.sweep*ratio,pitch=point.pitchRad+state.feather;
  return {...state,stroke,sweep,pitch,quaternion:new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,sweep,stroke,'ZYX'))};
}
function flightPoint(point,phase,radiusM,units){
  const state=wingSample(point,phase,radiusM);
  return new THREE.Vector3(radiusM/units,state.tipFlex/units,0).applyQuaternion(state.quaternion);
}
const colorFor=rad=>new THREE.Color(rad>Math.PI/6?0x16a34a:rad<-Math.PI/6?0xdc2626:0xeab308);
function traceGeometry(points,colors){
  const path=new THREE.CatmullRomCurve3(points,true),g=new THREE.TubeGeometry(path,points.length,.025,5,true),tints=[];
  for(let i=0;i<=points.length;i++){const c=colors[i%colors.length];for(let j=0;j<=5;j++)tints.push(c.r,c.g,c.b);}
  g.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));return g;
}
export function createWingFlight(aircraft){
  const {assembly,dimensions}=aircraft.wing,units=aircraft.calibration.metresPerUnit,radiusM=dimensions.ballToTipM*units;
  let point=null;
  const flights=assembly.wings.map(wing=>{
    const baseRotation=flyingWingRotation(assembly,wing);
    const trace=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.8}));trace.name='WR-02 tip sweep';wing.wrapper.add(trace);
    trace.quaternion.copy(baseRotation);
    const marker=new THREE.Mesh(new THREE.SphereGeometry(.07,10,8),new THREE.MeshBasicMaterial({color:0x16a34a}));wing.wrapper.add(marker);
    const balanceMarker=new THREE.Mesh(new THREE.TorusGeometry(.3/units,.018/units,8,40),new THREE.MeshBasicMaterial({color:0x7c3aed,toneMapped:false}));balanceMarker.rotation.y=Math.PI/2;wing.fold.add(balanceMarker);
    const bend={value:new Float32Array(32)};
    // Batches share geometry; materials/uniforms belong to each moving wing.
    wing.fold.traverse(mesh=>{
      if(!mesh.isMesh)return;mesh.frustumCulled=false;
      const clone=material=>{
        const m=material.clone(),previous=m.onBeforeCompile;
        m.onBeforeCompile=shader=>{previous.call(m,shader);shader.uniforms.fullWingBend=bend;
          shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>\nuniform float fullWingBend[32];`).replace('#include <begin_vertex>',`#include <begin_vertex>
float station = clamp((position.x + ${rootMount.pinReach.toFixed(8)}) / ${dimensions.ballToTipM.toFixed(8)}, 0.0, 1.0) * 31.0;
int stationIndex = min(int(station), 30);
transformed.y += mix(fullWingBend[stationIndex], fullWingBend[stationIndex + 1], station - float(stationIndex));`);
        };m.customProgramCacheKey=()=>'full-simulation-wing-flex-v1';return m;
      };mesh.material=Array.isArray(mesh.material)?mesh.material.map(clone):clone(mesh.material);
    });
    // Exhaust ribbons are in the wing's folded frame and inherit every pose.
    const count=jet.ventStarts.length,steps=18,g=new THREE.BufferGeometry(),positions=new THREE.Float32BufferAttribute(new Float32Array(count*steps*2*3),3),colors=new THREE.Float32BufferAttribute(new Float32Array(count*steps*2*4),4),indices=[];
    for(let line=0;line<count;line++)for(let i=0;i<steps-1;i++){const a=(line*steps+i)*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
    g.setAttribute('position',positions);g.setAttribute('color',colors);g.setIndex(indices);
    const streams=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));streams.frustumCulled=false;wing.fold.add(streams);
    // Use the actual WR-02 nozzle bounds, rather than the 10 m reference starts.
    const starts=wing.vents.flatMap(pivot=>{
      const box=pivot.userData.nozzleBounds;
      return Array.from({length:count/2},(_,i)=>new THREE.Vector3(THREE.MathUtils.lerp(box.min.x,box.max.x,(i+.5)/(count/2)),pivot.position.y,pivot.position.z));
    });
    return {wing,baseRotation,trace,marker,balanceMarker,bend,streams,positions,colors,starts,steps};
  });
  function setPoint(next){
    point=next;const samples=128,points=[],colors=[];
    for(let i=0;i<samples;i++){const phase=i/samples*Math.PI*2,state=wingSample(point,phase,radiusM);points.push(flightPoint(point,phase,radiusM,units));colors.push(colorFor(state.ventRad));}
    const geometry=traceGeometry(points,colors);for(const f of flights){if(f.trace.geometry!==geometry)f.trace.geometry.dispose();f.trace.geometry=geometry;}
  }
  function update(phase,{progress=0,foldLimit=90,motionScale=1,showExhaust=true,showTraces=true,time=0}={}){
    applyWingFold(assembly,progress,foldLimit);
    const state=wingSample(point,phase,radiusM),tip=flightPoint(point,phase,radiusM,units),color=colorFor(state.ventRad),closed=progress>0||motionScale<1;
    for(const f of flights){
      const {wing}=f;
      if(progress===0){
        wing.pin.quaternion.copy(f.baseRotation).multiply(state.quaternion.clone().slerp(new THREE.Quaternion(),1-motionScale));
        wing.pin.position.set(rootMount.pinReach,0,0).applyQuaternion(wing.pin.quaternion).sub(new THREE.Vector3(rootMount.pinReach,0,0));
      }
      for(let i=0;i<32;i++)f.bend.value[i]=jet.deflectionAt(state.deflection,i/31*bladeEnd)*motionScale/units;
      for(const vent of wing.vents)vent.rotation.x=closed?0:state.ventRad;
      f.balanceMarker.visible=point.balancePointMeters!==null&&!closed;
      if(f.balanceMarker.visible)f.balanceMarker.position.set(point.balancePointMeters/bladeEnd*(dimensions.ballToTipM-rootMount.pinReach),jet.deflectionAt(state.deflection,point.balancePointMeters)/units,.09);
      f.trace.visible=f.marker.visible=showTraces&&!closed;f.marker.position.copy(tip).applyQuaternion(f.baseRotation);f.marker.material.color.copy(color);
      f.streams.visible=showExhaust&&!closed;
      if(f.streams.visible){let index=0;
        for(const [line,start] of f.starts.entries()){
          const station=(start.x+rootMount.pinReach)/dimensions.ballToTipM*bladeEnd,bend=jet.deflectionAt(state.deflection,station)/units;
          for(let i=0;i<f.steps;i++){
            const t=i/(f.steps-1),distance=t*3.2/units*(.25+.75*state.valve),width=(.015+.04*t)/units;
            const alpha=(1-t)**.6*(.35+.6*state.valve)*(.5+.5*Math.sin((t*3-time*1.6+line*.19)*Math.PI*2)**2),c=new THREE.Color(0xd9480f).lerp(new THREE.Color(0x2f7fb5),Math.min(1,t*1.2));
            for(const side of [-1,1]){
              f.positions.setXYZ(index,start.x+side*width,start.y+bend-distance*Math.sin(state.ventRad),start.z+distance*Math.cos(state.ventRad));f.colors.setXYZW(index++,c.r,c.g,c.b,alpha);
            }
          }
        }f.positions.needsUpdate=f.colors.needsUpdate=true;
      }
    }
    aircraft.group.updateMatrixWorld(true);
    const delta=.0005,a=flightPoint(point,phase-delta,radiusM,units),b=flightPoint(point,phase+delta,radiusM,units),velocity=b.sub(a).multiplyScalar(units*point.frequencyHz*Math.PI/delta);
    velocity.y+=point.climbSpeedMps;velocity.z-=point.forwardSpeedMps;
    return {...state,tipSpeedMps:closed?0:velocity.length()};
  }
  return {setPoint,update,flights,radiusM};
}
