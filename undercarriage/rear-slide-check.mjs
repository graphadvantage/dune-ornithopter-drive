import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {withRearSlides} from './rear-slide.js';
import {createPoseRig,zeroPose,readPose} from './pose.js';
const catalog=JSON.parse(fs.readFileSync(new URL('../eight-wing/catalog/undercarriage.json',import.meta.url)));
const report=withRearSlides(catalog),base=createPoseRig(catalog),rig=createPoseRig(report);
assert.equal(catalog.joints.length,40);assert.equal(report.joints.length,42);assert.equal(rig.controls.length,22);
// Adding the proposed zeroed carriage does not change a single old joint frame.
for(const j of catalog.joints){
  const a=base.nodes.get(j.id).matrixWorld,b=rig.nodes.get(j.id).matrixWorld;
  base.group.updateMatrixWorld(true);rig.group.updateMatrixWorld(true);
  for(let i=0;i<16;i++)assert.ok(Math.abs(a.elements[i]-b.elements[i])<1e-12);
}
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-6,`${a.toArray()} != ${b.toArray()}`);
for(const rampAngle of [0,-13,-20]){
  rig.apply({...zeroPose(report),'H-01':rampAngle,'B-R01':37});
  const before=new Map([...rig.nodes].map(([id,node])=>[id,node.getWorldPosition(new THREE.Vector3())]));
  rig.setValue('B-L00',.8);
  assert.equal(rig.values['B-R00'],.8);assert.equal(rig.values['B-L00'],.8);
  const axis=new THREE.Vector3(...report.joints.find(j=>j.id==='B-R00').manualControl.axis).applyAxisAngle(new THREE.Vector3(1,0,0),THREE.MathUtils.degToRad(rampAngle));
  for(const [id,node] of rig.nodes){
    const expected=before.get(id).clone();if(id.startsWith('B-'))expected.addScaledVector(axis,.8/report.frame.metresPerLocalUnit);
    near(node.getWorldPosition(new THREE.Vector3()),expected);
  }
  assert.ok(axis.z<0,'Positive slide must move forward');
  assert.equal(rig.values['B-R01'],37,'Slide must retain independent hub rotation');
  const saved=rig.snapshot();assert.equal(saved.rearSlidesCoupled,true);
  assert.deepEqual(readPose(report,JSON.stringify(saved)),rig.values);
  delete saved.joints['B-R00'];delete saved.joints['B-L00'];
  assert.equal(readPose(report,JSON.stringify(saved))['B-R00'],0,'Legacy poses default only new slides to zero');
}
console.log('PASS: 22 controls; zeroed slide preserves authored frames; paired metric actuator is ramp-parallel at 0/-13/-20 degrees, carries the complete rear branches, retains independent hub rotations, JSON and legacy migration.');
