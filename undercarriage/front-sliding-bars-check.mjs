import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withFrontSlidingBars} from './front-sliding-bars.js';
import {withZeroReference,createPoseRig,zeroPose,readPose} from './pose.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const original=withRearLegSplay(withRearSparUnits(read('../eight-wing/catalog/undercarriage.json')));
const report=withFrontSlidingBars(original),baseline=read('./poses/zero-base.json');
const a=createPoseRig(withZeroReference(original,baseline,'ramp-down-base-3'));
const rig=createPoseRig(withZeroReference(report,baseline,'ramp-down-base-3'));
a.apply(zeroPose(original));rig.apply(zeroPose(report));
function same(a,b,label){a.elements.forEach((v,i)=>assert.ok(Math.abs(v-b.elements[i])<1e-12,label));}
const parts=report.components.map(c=>{const old=original.components.find(o=>o.object===c.object&&o.component===c.component),x=new THREE.Group(),y=new THREE.Group();a.attach(x,old);rig.attach(y,c);return {c,x,y};});
a.group.updateMatrixWorld(true);rig.group.updateMatrixWorld(true);
for(const {x,y} of parts)same(x.matrixWorld,y.matrixWorld,'Zero pose changed');
const scale=report.frame.metresPerLocalUnit;
for(const distance of [.1,.3,.5]){
 const settings={...zeroPose(report),'F-R01':distance,'F-R02':23,'F-R04':-15};a.apply(settings);rig.apply(settings);
 for(const {c,x,y} of parts){
  if(c.object==='Fuz'&&[128,129].includes(c.component)){
   const expected=x.matrixWorld.clone();expected.elements[14]+=distance/scale;same(y.matrixWorld,expected,'Bar failed to slide aft');
  }else same(x.matrixWorld,y.matrixWorld,`Unrelated transform changed ${c.object}/${c.component}`);
 }
 for(const [bar,bracket] of [[128,136],[129,140]]){
  const b=parts.find(p=>p.c.object==='Fuz'&&p.c.component===bar).y;
  const k=parts.find(p=>p.c.object==='Fuz'&&p.c.component===bracket).y;
  same(b.matrixWorld.clone().invert().multiply(k.matrixWorld),new THREE.Matrix4(),'Bracket moved relative to bar');
 }
 assert.equal(rig.values['F-L01'],distance);
 assert.deepEqual(readPose(rig.snapshot().zeroReference?withZeroReference(report,baseline,'ramp-down-base-3'):report,JSON.stringify(rig.snapshot())),rig.values);
}
assert.equal(report.components.find(c=>c.object==='Fuz'&&c.component===130).motionOwner,'airframe');
assert.equal(rig.controls.length,a.controls.length);
rig.apply(zeroPose(report));a.apply(zeroPose(original));for(const {x,y} of parts)same(x.matrixWorld,y.matrixWorld,'Reset changed zero');
console.log('PASS: paired mounting bars and brackets slide together aft 0–0.5m; midline chassis/outer rails fixed; all other poses, controls, JSON and zero/reset preserved.');
