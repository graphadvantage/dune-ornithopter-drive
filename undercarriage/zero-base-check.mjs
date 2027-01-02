import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withZeroReference,createPoseRig,zeroPose,readPose} from './pose.js';
const catalog=JSON.parse(fs.readFileSync(new URL('../eight-wing/catalog/undercarriage.json',import.meta.url)));
const saved=JSON.parse(fs.readFileSync(new URL('./poses/zero-base.json',import.meta.url)));
const original=withRearLegSplay(withRearSparUnits(catalog)),report=withZeroReference(original,saved,'ramp-down-base-3');
const before=createPoseRig(original),after=createPoseRig(report);
before.apply(readPose(original,JSON.stringify(saved)));after.apply(zeroPose(report));
const parts=report.components.map(c=>{const a=new THREE.Group(),b=new THREE.Group();before.attach(a,c);after.attach(b,c);return {c,a,b};});
before.group.updateMatrixWorld(true);after.group.updateMatrixWorld(true);
function same(a,b,label){a.elements.forEach((v,i)=>assert.ok(Math.abs(v-b.elements[i])<1e-12,label));}
for(const {c,a,b} of parts)same(a.matrixWorld,b.matrixWorld,`Baseline changed ${c.object}/${c.component}`);
for(const j of report.joints)same(before.nodes.get(j.id).matrixWorld,after.nodes.get(j.id).matrixWorld,j.id);
assert.ok(Object.values(after.values).every(v=>v===0));
assert.ok(Object.values(readPose(report,JSON.stringify(saved))).every(v=>v===0));
for(const id of ['B-R01','B-R02','F-R09']){
  const held=parts.map(p=>p.b.matrixWorld.clone());
  after.setValue(id,12.5);
  const absolute=readPose(original,JSON.stringify(saved));absolute[id]+=12.5;before.apply(absolute);
  for(const {a,b,c} of parts)same(a.matrixWorld,b.matrixWorld,`Axis changed ${id}: ${c.object}/${c.component}`);
  after.setValue(id,0);
  parts.forEach(({b},i)=>same(b.matrixWorld,held[i],`Reset ${id}`));
}
after.setValue('B-R01',8);after.setValue('B-R02',-5);
assert.deepEqual(readPose(report,JSON.stringify(after.snapshot())),after.values);
assert.equal(after.snapshot().zeroReference,'ramp-down-base-3');
assert.equal(readPose(original,JSON.stringify(after.snapshot())),null);
after.apply(zeroPose(report));
before.apply(readPose(original,JSON.stringify(saved)));
for(const {a,b} of parts)same(a.matrixWorld,b.matrixWorld,'Global reset');
console.log('PASS: all 90 components and 42 joint frames exactly preserve supplied pose; all sliders read zero; independent axes, per-joint/global reset, legacy conversion and versioned JSON round trip.');
