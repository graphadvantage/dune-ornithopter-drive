import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from '../wing-root/vendor/three.module.js';
import {createEightWings,mountLayout} from './assembly.js';
import {rootMount} from '../wing-root/structure.js';
import {wingStowPose} from './stow-path.js';
import {pairKeys,pairKey,pairTiltLimits,axisRange,clampAngles,readSavedOverrides,overrideSnapshot,spinLimit,overrideExtraDegrees} from './pair-overrides.js';
const {metadata}=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/airframe.json',import.meta.url))),limits=pairTiltLimits(mountLayout(metadata));
for(const limit of Object.values(limits)){
  assert.ok(limit>45&&limit<55,'Cup rim range includes the additional 15-degree override allowance');
  for(const angles of [{x:180,y:0,z:0},{x:-180,y:24,z:-30},{x:900,y:90,z:90},{x:NaN,y:Infinity,z:-Infinity}])for(const axis of [null,'x','y','z']){
    const p=clampAngles(angles,limit,axis);assert.ok(Object.values(p).every(Number.isFinite));
    assert.ok(Math.cos(p.y*Math.PI/180)*Math.cos(p.z*Math.PI/180)>=Math.cos(limit*Math.PI/180)-1e-12,'Combined Y/Z tilt stays inside the extended override envelope');
    for(const a of ['x','y','z']){const [lo,hi]=axisRange(p,a,limit);assert.ok(p[a]>=lo-1e-9&&p[a]<=hi+1e-9,'State matches slider endpoints');}
  }
}
assert.deepEqual(axisRange({x:0,y:0,z:0},'x',50),[-195,195]);assert.equal(spinLimit,195);assert.equal(overrideExtraDegrees,15);
const model=createEightWings(metadata,{batches:[]}),progress=.82,automatic=new Map();
model.setProgress(progress);for(const w of model.wings){automatic.set(w.mount.name,w.pin.matrix.clone());const p=wingStowPose(progress,w.mount);assert.equal(w.pose.rotationDeg.x,p.rollDeg);assert.equal(w.pose.rotationDeg.y,p.yawDeg);assert.equal(w.pose.rotationDeg.z,-p.ballDeg);}
const pairs=Object.fromEntries(pairKeys.map((key,i)=>[key,clampAngles({x:i*80-120,y:8-i*4,z:-18+i*5},limits[key])]));
model.setProgress(progress,pairs);
for(const w of model.wings){
  assert.deepEqual(w.pose.rotationDeg,pairs[pairKey(w.mount)]);
  const centre=w.pin.localToWorld(new THREE.Vector3(-rootMount.pinReach,0,0));assert.ok(centre.distanceTo(new THREE.Vector3(...w.mount.position))<1e-9,'Manual rotations keep the ball concentric');
  assert.ok(Math.abs(w.fold.rotation.y+wingStowPose(progress,w.mount).foldDeg*Math.PI/180)<1e-12,'Overrides leave the native hinge pose intact');
  const partner=model.wings.find(v=>pairKey(v.mount)===pairKey(w.mount)&&v!==w);assert.ok(w.pin.quaternion.angleTo(partner.pin.quaternion)<1e-7,'Pair rotations remain mirrored by their wrappers');
}
const snapshot=overrideSnapshot({enabled:true,pairs},progress),restored=readSavedOverrides(JSON.stringify(snapshot),limits);
assert.equal(restored.progress,progress);assert.equal(restored.enabled,true);assert.deepEqual(restored.pairs,snapshot.pairs);assert.equal(readSavedOverrides('not JSON',limits),null);
model.setProgress(progress);for(const w of model.wings)assert.deepEqual(w.pin.matrix.elements,automatic.get(w.mount.name).elements,'Turning off overrides restores the exact automatic transform');
console.log(JSON.stringify({pairs:pairKeys.length,sliders:pairKeys.length*3,limits,checks:'cup-edge coupling, fixed ball centres, native fold, mirrored pairs, saved snapshot, exact automatic reset'},null,2));
