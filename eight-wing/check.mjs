import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from '../wing-root/vendor/three.module.js';
import { surfaceTree } from './surfaces.js';
globalThis.document={createElement:()=>({width:128,height:128,getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
const {createEightWings}=await import('./assembly.js');
const {inspectClearance}=await import('./collision.js');
const {stowPose,rootMount}=await import('../wing-root/structure.js');
const data=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/airframe.json',import.meta.url)));
const model=createEightWings(data.metadata);
assert.equal(model.wings.length,8);
assert.equal(data.metadata.removedObjects.length,8);
assert.ok(data.parts.every(p=>!/^rotor/.test(p.name)));
assert.equal(data.metadata.gear,'authored ground rest');
assert.equal(data.metadata.ramp,'authored ground rest');
assert.ok(data.parts.filter(p=>/gear|apparel/i.test(p.name)).every(p=>p.pose==='authored ground rest'));
const bodyBox=new THREE.Box3();
for(const p of data.parts)for(let i=0;i<p.positions.length;i+=3)bodyBox.expandByPoint(new THREE.Vector3(...p.positions.slice(i,i+3)));
for(const progress of [0,.2,.6,.8,1]) {
  const pose=stowPose(progress);model.setProgress(progress);
  model.compiled.source.setPose(pose.foldDeg);model.compiled.source.setBall(pose.ballDeg);
  model.compiled.source.group.updateMatrixWorld(true);
  for(const w of model.wings)for(const point of [[0,0,0],[10,0,0],[8,.05,.2]]) {
    const expected=new THREE.Vector3(...point).applyMatrix4(model.compiled.source.foldPivot.matrixWorld);
    expected.x+=rootMount.pinReach;expected.applyMatrix4(w.wrapper.matrixWorld);
    const actual=new THREE.Vector3(...point).applyMatrix4(w.fold.matrixWorld);
    assert.ok(actual.distanceTo(expected)<1e-9,'Native wing-root fold and ball kinematics must match on both sides');
  }
}
assert.ok(Math.abs(data.metadata.carbonLength-8.94)<1e-8);
assert.ok(Math.abs(model.compiled.area-3.16275)<1e-5);
model.setProgress(0);
for(const w of model.wings){
  const ball=new THREE.Vector3(-rootMount.pinReach,0,0).applyMatrix4(w.pin.matrixWorld);
  assert.ok(ball.distanceTo(new THREE.Vector3(...w.mount.exteriorSphere.center))<1e-9,'Root and fitted cup curvature must be concentric');
  assert.ok(w.mount.seatOffset<0,'Root centre must sit inside the socket');
  assert.ok(w.mount.exteriorSphere.rmsError<.0003,'Exterior spherical patch fit must be within 0.3mm RMS');
  const axis=new THREE.Vector3(1,0,0).transformDirection(w.wrapper.matrixWorld);
  assert.ok(axis.distanceTo(new THREE.Vector3(...w.mount.axis))<1e-9,'Resting cant must match the measured socket axis');
  assert.ok(w.mount.openingRadius>=.4049);
}
for(let i=0;i<model.wings.length;i+=2){
  const a=model.wings[i].mount.position,b=model.wings[i+1].mount.position;
  assert.ok(Math.abs(a[0]+b[0])<1e-9&&Math.abs(a[1]-b[1])<1e-9&&Math.abs(a[2]-b[2])<1e-9,'Each concentric seating solution must mirror left/right');
}
const positions=[];
for(const p of data.parts)for(const i of p.indices)positions.push(...p.positions.slice(i*3,i*3+3));
const bodySurface=surfaceTree(new THREE.Float32BufferAttribute(positions,3));
let clearance;
try{clearance=inspectClearance(model,bodyBox,Number(process.argv[2]||1000),null,bodySurface);}
catch(error){if(!error.collision)throw error;clearance={status:'overlap',firstOverlap:error.collision};}
const result={wings:8,bodyLength:data.metadata.airframeLength,carbonLength:8.94,hingeToTip:10,totalWingArea:model.compiled.area*8,
  batchesPerWing:model.compiled.batches.length,clearance};
await fs.writeFile(new URL('./clearance.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
if(clearance.status==='overlap')process.exitCode=1;
