import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withZeroReference,createPoseRig,zeroPose,readPose} from './pose.js';
const catalog=JSON.parse(fs.readFileSync(new URL('../eight-wing/catalog/undercarriage.json',import.meta.url)));
const baseline=JSON.parse(fs.readFileSync(new URL('./poses/zero-base.json',import.meta.url)));
const original=withRearLegSplay(withRearSparUnits(catalog));
const report=withZeroReference(original,baseline,'ramp-down-base-3'),before=createPoseRig(original),after=createPoseRig(report);
before.apply(readPose(original,JSON.stringify(baseline)));after.apply(zeroPose(report));
function same(a,b,label){a.elements.forEach((v,i)=>assert.ok(Math.abs(v-b.elements[i])<1e-12,label));}
const meshes=report.components.map(c=>{const a=new THREE.Group(),b=new THREE.Group();before.attach(a,c);after.attach(b,c);return {c,a,b};});
before.group.updateMatrixWorld(true);after.group.updateMatrixWorld(true);
for(const {a,b,c} of meshes)same(a.matrixWorld,b.matrixWorld,`Zero changed ${c.object}/${c.component}`);
for(const j of original.joints)same(before.nodes.get(j.id).matrixWorld,after.nodes.get(j.id).matrixWorld,`Zero changed ${j.id}`);
assert.equal(after.controls.length,22);
assert.equal(report.components.length,original.components.length);
const right=after.nodes.get('B-R06').getWorldPosition(new THREE.Vector3());
const left=after.nodes.get('B-L06').getWorldPosition(new THREE.Vector3());
const anchorR=after.nodes.get('B-R07').getWorldPosition(new THREE.Vector3());
for(const angle of [-25,15,40]){
  after.apply({...zeroPose(report),'B-R07':angle});
  for(const {a,b,c} of meshes)if(!/^B-[RL]0[4-6]$/.test(c.motionOwner))same(a.matrixWorld,b.matrixWorld,`Unrelated part moved: ${c.object}/${c.component}`);
  const r=after.nodes.get('B-R06').getWorldPosition(new THREE.Vector3()),l=after.nodes.get('B-L06').getWorldPosition(new THREE.Vector3());
  assert.ok(r.distanceTo(right)>.001);assert.ok(l.distanceTo(left)>.001);
  assert.ok(after.nodes.get('B-R07').getWorldPosition(new THREE.Vector3()).distanceTo(anchorR)<1e-12);
  assert.equal(after.values['B-L07'],-angle);
  assert.ok(angle*(r.x-right.x)>0&&angle*(l.x-left.x)<0,'Positive splay should spread both legs outward');
  console.log(`Splay ${angle}°: right skid ΔX ${(r.x-right.x).toFixed(4)}, left skid ΔX ${(l.x-left.x).toFixed(4)} local`);
  assert.deepEqual(readPose(report,JSON.stringify(after.snapshot())),after.values);
}
after.setValue('B-R07',0);
for(const {a,b} of meshes)same(a.matrixWorld,b.matrixWorld,'Reset changed zero');
const legacy=before.snapshot();const loaded=readPose(report,JSON.stringify(legacy));
assert.equal(loaded['B-R07'],0);assert.equal(loaded['B-L07'],0);
console.log('PASS: added paired splay DoF carries only main leg/knuckle/skid about existing clevis center; fixed upstream geometry; exact zero/reset; mirrored controls; JSON and old-pose migration.');
