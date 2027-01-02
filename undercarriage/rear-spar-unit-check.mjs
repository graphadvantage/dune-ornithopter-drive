import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {createPoseRig,zeroPose,readPose} from './pose.js';
import {withRearSparUnits} from './rear-spar-units.js';
const original=JSON.parse(fs.readFileSync(new URL('../eight-wing/catalog/undercarriage.json',import.meta.url)));
const data=JSON.parse(fs.readFileSync(new URL('../meshes/eight-wing/airframe.json',import.meta.url)));
const report=withRearSparUnits(original,data),before=createPoseRig(original),after=createPoseRig(report);
const meshes=[];
for(const source of original.components){
  const target=report.components.find(c=>c.object===source.object&&c.component===source.component);
  const a=new THREE.Group(),b=new THREE.Group();before.attach(a,source);after.attach(b,target);meshes.push({source,target,a,b});
}
const reference={...zeroPose(original),'H-01':-20};before.apply(reference);after.apply(reference);
function same(a,b,label){for(let i=0;i<16;i++)assert.ok(Math.abs(a.elements[i]-b.elements[i])<1e-12,`${label}: matrix entry ${i}`);}
// At the chosen reference, every part stays exactly where it was. Nothing is
// snapped, stretched or moved independently to make a connection look correct.
for(const {source,a,b} of meshes)same(a.matrixWorld,b.matrixWorld,`${source.object}/${source.component}`);
for(const j of original.joints)same(before.nodes.get(j.id).matrixWorld,after.nodes.get(j.id).matrixWorld,j.id);
const fixed=meshes.filter(({source,target})=>source.motionOwner.startsWith('B-')||target.motionOwner.startsWith('rear-spar-'));
const fixedMatrices=fixed.map(({b})=>b.matrixWorld.clone());
for(const angle of [0,-13,-40,30]){
  after.apply({...zeroPose(report),'H-01':angle});
  fixed.forEach(({b},i)=>same(b.matrixWorld,fixedMatrices[i],'Airframe unit moved with ramp'));
}
for(const side of ['R','L']){
  assert.equal(report.joints.find(j=>j.id===`B-${side}01`).manualControl.parent,`rear-spar-${side}`);
  assert.equal(report.joints.find(j=>j.id===`B-${side}02`).manualControl.parent,`B-${side}01`);
  const spar=report.components.find(c=>c.object==='apparel'&&c.component===(side==='R'?3:4));
  assert.equal(spar.motionOwner,`rear-spar-${side}`);
}
// Ramp-borne hardware was not absorbed into the airframe unit.
for(const j of report.joints.filter(j=>j.id.startsWith('A-')||j.id==='H-02'))assert.equal(j.manualControl.parent,original.joints.find(p=>p.id===j.id).manualControl.parent);
for(const c of report.components.filter(c=>c.object==='apparel'&&c.component>=19))assert.equal(c.motionOwner,original.components.find(p=>p.object===c.object&&p.component===c.component).motionOwner);
assert.equal(after.controls.length,21);assert.equal(report.joints.length,40);assert.equal(original.joints.find(j=>j.id==='B-R01').manualControl.parent,'H-01');
after.setValue('B-R01',23);after.setValue('B-R02',-7);assert.equal(after.values['B-R01'],23);assert.equal(after.values['B-R02'],-7);
assert.deepEqual(readPose(report,JSON.stringify(after.snapshot())),after.values);
console.log('PASS: exact -20° reference transforms for all 90 parts and 40 joints; fixed two-cutout spars and entire B branches independent of ramp; original spar/mount spacing; hook/spike/kick parents retained; 21 controls and JSON round trip.');


assert.equal(report.joints.some(j=>/^B-[RL]00$/.test(j.id)),false);
assert.equal(report.sparExtensions,undefined);
assert.equal(report.components.length,original.components.length);
for(const side of ['R','L']){
  assert.deepEqual(report.joints.find(j=>j.id===`B-${side}01`).components,original.joints.find(j=>j.id===`B-${side}01`).components);
}
for(const angle of [-30,15,45]){
  after.apply({...zeroPose(report),'B-R01':angle});
  const held=meshes.map(({b})=>b.matrixWorld.clone());
  after.setValue('H-01',35);
  meshes.forEach(({source,target,b},i)=>{
    if(source.motionOwner.startsWith('B-')||target.motionOwner.startsWith('rear-spar-'))same(b.matrixWorld,held[i],'Ramp moved articulated airframe rear gear');
  });
}
console.log('PASS: no additional geometry or pivot; original B-01/B-02 bearing hardware and gear articulate; articulated rear gear remains independent of ramp.');

after.apply(zeroPose(report));
const supports=meshes.filter(({target})=>target.motionOwner.startsWith('rear-spar-'));
const atZero=supports.map(({b})=>b.matrixWorld.clone());
const pin=meshes.find(({source})=>source.object==='apparel'&&source.component===16).b;
const pinZero=pin.matrixWorld.clone();
const bearing=meshes.find(({source})=>source.object==='apparel'&&source.component===12).b;
const bearingZero=bearing.matrixWorld.clone();
const swivelMesh=meshes.find(({source})=>source.object==='apparel'&&source.component===18).b;
const swivelZero=swivelMesh.matrixWorld.clone();
for(const [hub,swivel] of [[35,0],[0,-40],[-25,30]]){
  after.apply({...zeroPose(report),'B-R01':hub,'B-R02':swivel});
  supports.forEach(({b},i)=>same(b.matrixWorld,atZero[i],'Support moved with B-01/B-02'));
  if(hub)assert.ok(bearing.matrixWorld.elements.some((v,i)=>Math.abs(v-bearingZero.elements[i])>1e-6),'B-01 bearing hardware should rotate');
  if(swivel)assert.ok(swivelMesh.matrixWorld.elements.some((v,i)=>Math.abs(v-swivelZero.elements[i])>1e-6),'B-02 swivel hardware should rotate');
  if(hub)assert.ok(pin.matrixWorld.elements.some((v,i)=>Math.abs(v-pinZero.elements[i])>1e-6),'B-01 axle should rotate');
}
console.log('PASS: support spars stay exactly at zero under independent and combined B-01/B-02 movement; axle still rotates.');
