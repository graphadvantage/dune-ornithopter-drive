import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withFrontSlidingBars} from './front-sliding-bars.js';
import {withFrontDiagonalActuators} from './front-diagonal-actuators.js';
import {withFrontAftBraces} from './front-aft-braces.js';
import {withFrontBracketLift} from './front-bracket-lift.js';
import {withZeroReference,createPoseRig,zeroPose,readPose} from './pose.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const original=withFrontDiagonalActuators(withFrontSlidingBars(withRearLegSplay(withRearSparUnits(read('../eight-wing/catalog/undercarriage.json')))));
const report=withFrontBracketLift(withFrontAftBraces(original)),baseline=read('./poses/zero-base.json');
const old=withZeroReference(original,baseline,'ramp-down-base-3'),current=withZeroReference(report,baseline,'ramp-down-base-3');
const a=createPoseRig(old),b=createPoseRig(current);a.apply(zeroPose(old));b.apply(zeroPose(current));
const same=(a,b,label)=>a.elements.forEach((v,i)=>assert.ok(Math.abs(v-b.elements[i])<1e-12,label));
for(const j of original.joints.filter(j=>!/^F-[RL]0[89]$/.test(j.id)))same(a.nodes.get(j.id).matrixWorld,b.nodes.get(j.id).matrixWorld,`Zero changed ${j.id}`);
const parts=report.components.map(c=>{const m=new THREE.Group();b.attach(m,c);return {c,m};});b.group.updateMatrixWorld(true);
const zeroMatrices=parts.map(p=>p.m.matrixWorld.clone());
const point=id=>b.nodes.get(id).getWorldPosition(new THREE.Vector3());
const rests=Object.fromEntries(['R','L'].map(side=>[side,{skidY:point(`F-${side}05`).y,
 brace:point(`F-${side}08`).applyMatrix4(b.nodes.get(`F-${side}05`).matrixWorld.clone().invert()),
 length:point(`F-${side}08`).distanceTo(point(`F-${side}09`))}]));
for(const angle of [15,45]){
 b.apply({...zeroPose(current),'F-R10':angle});
 assert.equal(b.values['F-L10'],angle);
 for(const side of ['R','L']){
  const center=point(`F-${side}10`),slide=point(`F-${side}01`);
  assert.ok(center.distanceTo(slide)<1e-12,'Bracket lift must rotate in place at its slide center');
  assert.deepEqual(report.joints.find(j=>j.id===`F-${side}10`).manualControl.axis,[1,0,0]);
 }
 for(const side of ['R','L'])assert.ok(point(`F-${side}05`).y>rests[side].skidY,'Positive lift must raise both skids');
 for(const component of [128,129,130]){const at=parts.findIndex(p=>p.c.object==='Fuz'&&p.c.component===component);same(parts[at].m.matrixWorld,zeroMatrices[at],'Mounting bar/chassis rotated with lift');}
}
for(const values of [
 {'F-R01':.4,'F-R10':60,'F-R04':-35,'F-R05':20,'F-R08':30,'F-R09':50},
 {'F-R02':30,'F-R03':-20,'F-R10':-25,'F-R04':45,'F-R05':-40,'F-R08':-70,'F-R09':-10},
]){
 b.apply({...zeroPose(current),...values});
 for(const side of ['R','L']){
  const skid=b.nodes.get(`F-${side}05`),anchor=point(`F-${side}08`).applyMatrix4(skid.matrixWorld.clone().invert());
  assert.ok(anchor.distanceTo(rests[side].brace)<1e-12,'Brace lower seat left skid');
  assert.ok(Math.abs(point(`F-${side}08`).distanceTo(point(`F-${side}09`))-rests[side].length)<1e-12,'Brace length changed');
 }
 const lower=b.nodes.get('F-R08').matrixWorld.clone();b.setValue('F-R09',15);same(lower,b.nodes.get('F-R08').matrixWorld,'Upper seat pulled brace off skid');
 assert.deepEqual(readPose(current,JSON.stringify(b.snapshot())),b.values);
}
b.apply(zeroPose(current));parts.forEach(({m},i)=>same(m.matrixWorld,zeroMatrices[i],'Reset changed geometry'));
const legacy=readPose(current,JSON.stringify(a.snapshot()));assert.equal(legacy['F-R10'],0);assert.equal(legacy['F-L10'],0);
assert.equal(b.controls.length,a.controls.length+1);assert.equal(report.components.length,original.components.length);
console.log('PASS: paired bracket lift raises front gear about transverse horizontal axis; bars translate only, chassis stays fixed; anchored aft brace follows skid under mixed controls; upper end free; zero/reset/legacy JSON preserved, 23 controls.');
