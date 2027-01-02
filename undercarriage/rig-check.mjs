import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {createPoseRig,zeroPose,poseSnapshot,readPose,pairControls} from './pose.js';
const report=JSON.parse(fs.readFileSync(new URL('../eight-wing/catalog/undercarriage.json',import.meta.url)));
const rig=createPoseRig(report),scale=report.frame.metresPerLocalUnit,meshes=[];
assert.equal(pairControls(report).length,21);
for(const pair of pairControls(report)){
 if(!pair.mirrorId)continue;
 rig.apply(zeroPose(report));rig.setValue(pair.id,pair.joint.manualControl.kind==='prismatic'?.3:42);
 assert.equal(rig.values[pair.mirrorId],rig.values[pair.id]*pair.factor);
 const right=report.joints.find(j=>j.id===pair.id),left=report.joints.find(j=>j.id===pair.mirrorId);
 const a=right.manualControl.axis,b=left.manualControl.axis;
 const reflected=right.manualControl.kind==='prismatic'?[-a[0],a[1],a[2]]:[a[0],-a[1],-a[2]];
 assert.ok(reflected.reduce((sum,x,i)=>sum+x*b[i]*pair.factor,0)>.999,'Mirror angular/linear direction mismatch');
}
assert.equal(report.version,2);assert.equal(report.components.length,90);assert.equal(report.joints.length,40);
const vec=p=>new THREE.Vector3(...p),near=(a,b,t=1e-6)=>assert.ok(a.distanceTo(b)<t,`${a.toArray()} != ${b.toArray()}`);
for(const c of report.components){
  const mesh=new THREE.Group();rig.attach(mesh,c);meshes.push([c,mesh]);
}
function origin(mesh){return mesh.getWorldPosition(new THREE.Vector3());}
rig.apply(zeroPose(report));
for(const [c,mesh] of meshes)near(origin(mesh),vec([0,0,0]));
for(const j of report.joints)near(origin(rig.nodes.get(j.id)),vec(j.centerLocal));
// Both slide entries act as one U-carriage, without moving the fixed center rib,
// guides, rear gear or ramp; translation is physical metres, not model units.
const before=new Map(meshes.map(([c,m])=>[c,origin(m)]));
rig.setValue('F-L01',.37);
assert.equal(rig.values['F-R01'],.37);assert.equal(rig.values['F-L01'],.37);
for(const [c,m] of meshes){
  const owner=c.motionOwner,expected=before.get(c).clone();
  if(owner.startsWith('F-'))expected.z+=.37/scale;
  near(origin(m),expected);
}
// Inner swivel retains its own hinge position and rotates the outer sleeve and
// leg chain around the measured cheek axis, carrying the whole tongue component.
rig.apply(zeroPose(report));
const j=report.joints.find(j=>j.id==='F-R02'),p=vec(j.centerLocal),axis=vec(j.manualControl.axis).normalize();
const childBefore=origin(rig.nodes.get('F-R03'));
rig.setValue('F-R02',45);
near(origin(rig.nodes.get('F-R02')),p);
near(origin(rig.nodes.get('F-R03')),childBefore.clone().sub(p).applyAxisAngle(axis,Math.PI/4).add(p));
// Ramp hinge carries all rear/anchor branches; it leaves the front chain fixed.
rig.apply(zeroPose(report));const rearBefore=origin(rig.nodes.get('B-R06')),frontBefore=origin(rig.nodes.get('F-R05'));
const h=report.joints.find(j=>j.id==='H-01');rig.setValue('H-01',30);
near(origin(rig.nodes.get('F-R05')),frontBefore);
near(origin(rig.nodes.get('B-R06')),rearBefore.clone().sub(vec(h.centerLocal)).applyAxisAngle(vec(h.manualControl.axis),Math.PI/6).add(vec(h.centerLocal)));
// Exercise every control, its descendants, and exact reset. Components never
// receive geometry scaling, and each motion owner belongs to the finite tree.
for(const j of report.joints){
  rig.apply(zeroPose(report));rig.setValue(j.id,j.manualControl.kind==='prismatic'?.2:37);
  assert.equal(rig.values[j.id],j.manualControl.kind==='prismatic'?.2:37);
  for(const node of rig.nodes.values())assert.ok(node.matrixWorld.elements.every(Number.isFinite));
  for(const [,m] of meshes)near(m.scale,vec([1,1,1]));
}
rig.apply(zeroPose(report));for(const [,m] of meshes)near(origin(m),vec([0,0,0]));
rig.setValue('F-R01',.28);rig.setValue('F-R02',-41.2);rig.setValue('H-01',24.3);
const snapshot=poseSnapshot(report,rig.values),restored=readPose(report,JSON.stringify(snapshot));assert.deepEqual(restored,rig.values);
assert.equal(readPose(report,JSON.stringify({...snapshot,catalogVersion:1})),null);
assert.equal(readPose(report,JSON.stringify({...snapshot,sourceAsset:'different'})),null);
assert.equal(readPose(report,'{bad json'),null);
assert.equal(readPose(report,JSON.stringify({...snapshot,joints:{'F-R02':{value:'NaN'}}})),null);
assert.throws(()=>rig.setValue('F-R02',NaN));
console.log('PASS: 21 controls and mirror directions; 90 component rest poses; linked metric slides; inner swivel and ramp propagation; 40 finite rigid controls; exact reset; JSON round trip and invalid-state rejection.');

// Kick plate folds up at the inboard slope transition and follows the main ramp.
rig.apply(zeroPose(report));
const kick=report.joints.find(j=>j.id==='H-02');
assert.equal(kick.manualControl.parent,'H-01');
assert.ok(kick.centerLocal[2]<4.13,'Kick hinge must be inboard of the ramp box aft lip');
const [kickSpec,kickMesh]=meshes.find(([c])=>c.object==='apparel'&&c.component===41);
const deck=meshes.find(([c])=>c.object==='apparel'&&c.component===0)[1];
const tip=vec(kickSpec.boundsLocal[1]),restTip=kickMesh.localToWorld(tip.clone()),deckBefore=deck.matrixWorld.clone();
rig.setValue('H-02',90);rig.group.updateMatrixWorld(true);
assert.ok(kickMesh.localToWorld(tip.clone()).y>restTip.y,'Positive kick-plate angle must fold upward');
assert.deepEqual(deck.matrixWorld.elements,deckBefore.elements,'Kick fold must not move the main ramp');
near(origin(rig.nodes.get('H-02')),vec(kick.centerLocal));
const beforeParent=kickMesh.localToWorld(tip.clone());rig.setValue('H-01',25);rig.group.updateMatrixWorld(true);
near(kickMesh.localToWorld(tip.clone()),beforeParent.sub(vec(h.centerLocal)).applyAxisAngle(vec(h.manualControl.axis),THREE.MathUtils.degToRad(25)).add(vec(h.centerLocal)));
const legacy=rig.snapshot();delete legacy.joints['H-02'];const migrated=readPose(report,JSON.stringify(legacy));
assert.equal(migrated['H-02'],0);for(const j of report.joints)if(j.id!=='H-02')assert.equal(migrated[j.id],rig.values[j.id]);
console.log('PASS: inboard kick-plate hinge; upward folding; independent main-ramp pose; parent following; older saved poses default only the new control to zero.');

// A-03 shares the actual A-01 shaft, including after support-leg and ramp motion.
rig.apply(zeroPose(report));
for(const side of ['R','L']){
  const anchor=report.joints.find(j=>j.id===`A-${side}03`),shaft=report.joints.find(j=>j.id===`A-${side}01`);
  assert.deepEqual(anchor.centerLocal,shaft.centerLocal);
  assert.deepEqual(anchor.axis,shaft.axis);
  assert.equal(anchor.manualControl.parent,shaft.manualControl.parent);
  assert.equal(anchor.sharedAxleWith,shaft.id);
}
rig.setValue('A-R01',-32);rig.setValue('A-R03',47);rig.setValue('A-R04',63);rig.setValue('H-01',28);
for(const side of ['R','L']){
  const anchor=rig.nodes.get(`A-${side}03`),shaft=rig.nodes.get(`A-${side}01`);
  near(origin(anchor),origin(shaft));
  const a=vec([1,0,0]).applyQuaternion(anchor.getWorldQuaternion(new THREE.Quaternion()));
  const b=vec([1,0,0]).applyQuaternion(shaft.getWorldQuaternion(new THREE.Quaternion()));
  near(a,b);
}
console.log('PASS: A-R03/A-L03 share A-R01/A-L01 centers and axes through independent spike angles, support-leg motion and main-ramp motion.');
