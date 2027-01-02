import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {catalogGeometry} from './mesh-components.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withFrontSlidingBars} from './front-sliding-bars.js';
import {withFrontDiagonalActuators} from './front-diagonal-actuators.js';
import {withFrontAftBraces} from './front-aft-braces.js';
import {withFrontBracketLift} from './front-bracket-lift.js';
import {withFrontStrutSlides} from './front-strut-slides.js';
import {withZeroReference,createPoseRig,zeroPose,readPose} from './pose.js';
import {createLandingGearMotion} from './landing-gear.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const data=read('../meshes/eight-wing/airframe.json'),source=JSON.stringify(data);
const raw=[withRearSparUnits,withRearLegSplay,withFrontSlidingBars,withFrontDiagonalActuators,withFrontAftBraces,withFrontBracketLift].reduce((r,f)=>f(r),read('../eight-wing/catalog/undercarriage.json'));
const old=withZeroReference(raw,read('./poses/zero-base.json'),'ramp-down-base-3'),report=withFrontStrutSlides(old,data);
const motion=createLandingGearMotion(report,read('./poses/flight.json')),a=createPoseRig(old),rig=createPoseRig(report);
// Bind the actual indexed render geometry, keeping licensed source buffers intact.
for(const c of report.frontStrutSlides){
 const part=data.parts.find(p=>p.name===c.object),entry=catalogGeometry(part,report.components.filter(s=>s.object===part.name)).entries.find(e=>e.spec.component===c.component);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));geometry.setIndex(entry.indices);
 const mesh=new THREE.Mesh(geometry);rig.attach(mesh,{object:c.object,component:c.component,motionOwner:c.lower});c.testMesh=mesh;
}
for(const c of report.frontStrutSlides.filter(c=>c.component===9)){
 const first=c.profile[0],last=c.profile.at(-1);
 const base=report.frontStrutSlides.find(other=>other.side===c.side&&other.component===6).profile;
 assert.ok(first[1]<base[0][1]&&Math.abs(last[1]-base.at(-1)[1])<1e-10,'Aft rail must curve upward from the lower-third starting path toward the strut root');
}
const transitions=[motion.createTransition(zeroPose(old),true),motion.createTransition(motion.stowedPose,false)];
let minMargin=Infinity,maxExtension=0,maxBraceExtension=0,maxStep=0,stepAt;
for(const transition of transitions){let previous=new Map();
 for(let t=0;t<=transition.duration;t+=25){
  const values=transition.at(t);rig.apply(values);a.apply(values);
  for(const j of old.joints.filter(j=>!/^F-[RL]0[79]$/.test(j.id)))a.nodes.get(j.id).matrixWorld.elements.forEach((v,i)=>assert.ok(Math.abs(v-rig.nodes.get(j.id).matrixWorld.elements[i])<1e-12,`Unrelated pivot moved ${j.id}`));
  for(const measurement of rig.strutSlides.measurements){minMargin=Math.min(minMargin,measurement.headMarginM);maxExtension=Math.max(maxExtension,measurement.extensionM);if(measurement.joint.endsWith('08'))maxBraceExtension=Math.max(maxBraceExtension,Math.abs(measurement.extensionM));}
  for(const c of report.frontStrutSlides){
   const lowerSource=new THREE.Vector3(...c.lowerSource),measurement=rig.strutSlides.measurements.find(m=>m.joint===c.lower),axis=new THREE.Vector3(...c.rodVector).normalize();
   const upperSource=lowerSource.clone().add(new THREE.Vector3(...c.rodVector)).addScaledVector(axis,measurement.extensionM/report.frame.metresPerLocalUnit);
   const drawnLower=lowerSource.applyMatrix4(c.testMesh.matrixWorld),drawnUpper=upperSource.applyMatrix4(c.testMesh.matrixWorld);
   assert.ok(drawnLower.distanceTo(rig.nodes.get(c.lower).getWorldPosition(new THREE.Vector3()))<1e-10,'Rendered rod detached at lower pivot');
   assert.ok(drawnUpper.distanceTo(rig.nodes.get(c.upper).getWorldPosition(new THREE.Vector3()))<1e-10,'Rendered rod detached at upper pivot');
   const p=rig.nodes.get(c.upper).getWorldPosition(new THREE.Vector3());if(previous.has(c.upper)){const step=p.distanceTo(previous.get(c.upper))*report.frame.metresPerLocalUnit;if(step>maxStep){maxStep=step;stepAt={t,joint:c.upper,stow:transition.stow};}}previous.set(c.upper,p);
  }
 }
}
console.log({minMargin,maxExtension,maxBraceExtension,maxStep,stepAt});
assert.ok(minMargin>=0,'Upper pin or brace head escapes the main strut casing');
assert.ok(maxBraceExtension<1e-8,'Aft brace should remain rigid');
assert.ok(maxStep<.2,'Upper seat jumps instead of sliding smoothly');
assert.equal(JSON.stringify(data),source);assert.deepEqual(readPose(report,JSON.stringify(rig.snapshot())),rig.values);
console.log('PASS: internal lower-third upper slides remain enclosed through stow/unstow, with connected endpoints and unchanged lower pivots, unrelated joints, source buffers and pose values.');
