import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withFrontSlidingBars} from './front-sliding-bars.js';
import {withFrontDiagonalActuators} from './front-diagonal-actuators.js';
import {withZeroReference,createPoseRig,zeroPose,readPose} from './pose.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const original=withFrontSlidingBars(withRearLegSplay(withRearSparUnits(read('../eight-wing/catalog/undercarriage.json'))));
const report=withFrontDiagonalActuators(original),baseline=read('./poses/zero-base.json');
const oldReport=withZeroReference(original,baseline,'ramp-down-base-3'),newReport=withZeroReference(report,baseline,'ramp-down-base-3');
const a=createPoseRig(oldReport),b=createPoseRig(newReport);a.apply(zeroPose(oldReport));b.apply(zeroPose(newReport));
const same=(a,b,label)=>a.elements.forEach((v,i)=>assert.ok(Math.abs(v-b.elements[i])<1e-12,label));
for(const j of original.joints)same(a.nodes.get(j.id).matrixWorld,b.nodes.get(j.id).matrixWorld,`Parked zero changed ${j.id}`);
for(const side of ['R','L']){
 assert.equal(report.joints.find(j=>j.id===`F-${side}06`).manualControl.parent,`F-${side}05`);
 assert.equal(report.joints.find(j=>j.id===`F-${side}07`).manualControl.parent,`F-${side}06`);
 for(const id of ['08','09'])assert.deepEqual(report.joints.find(j=>j.id===`F-${side}${id}`),original.joints.find(j=>j.id===`F-${side}${id}`));
}
const lower=b.nodes.get('F-R06'),upper=b.nodes.get('F-R07'),skid=b.nodes.get('F-R05');
const point=n=>n.getWorldPosition(new THREE.Vector3());
const restOffset=point(lower).applyMatrix4(skid.matrixWorld.clone().invert());
const length=point(lower).distanceTo(point(upper));
for(const pose of [
 {'F-R06':30,'F-R07':0},
 {'F-R01':.4,'F-R04':-70,'F-R05':20,'F-R06':-45,'F-R07':50},
 {'F-R02':35,'F-R03':-20,'F-R04':40,'F-R05':-30,'F-R06':75,'F-R07':-70},
]){
 const values={...zeroPose(newReport),...pose};b.apply(values);a.apply(values);
 assert.ok(point(lower).applyMatrix4(skid.matrixWorld.clone().invert()).distanceTo(restOffset)<1e-12,'Lower attachment left skid');
 assert.ok(Math.abs(point(lower).distanceTo(point(upper))-length)<1e-12,'Actuator length changed');
 const lowerBefore=lower.matrixWorld.clone(),actuatorBefore=point(upper);
 b.setValue('F-R07',12);same(lower.matrixWorld,lowerBefore,'Upper slider moved lower joint');assert.ok(point(upper).distanceTo(actuatorBefore)<1e-12,'Upper slider moved free-end center');
 for(const j of report.joints.filter(j=>!/^F-[RL]0[67]$/.test(j.id)))same(a.nodes.get(j.id).matrixWorld,b.nodes.get(j.id).matrixWorld,`Unrelated joint changed ${j.id}`);
 assert.deepEqual(readPose(newReport,JSON.stringify(b.snapshot())),b.values);
}
b.apply(zeroPose(newReport));a.apply(zeroPose(oldReport));for(const j of original.joints)same(a.nodes.get(j.id).matrixWorld,b.nodes.get(j.id).matrixWorld,`Reset changed ${j.id}`);
assert.deepEqual(report.components,original.components);assert.equal(b.controls.length,a.controls.length);
console.log('PASS: skid-anchored diagonal actuators pivot about F-06; free upper end and F-07 hardware follow without length change; mixed slide/leg/pin inputs retain lower contact; aft braces/unrelated joints/zero/reset/JSON unchanged.');
