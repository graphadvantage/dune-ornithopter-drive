import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as THREE from '../wing-root/vendor/three.module.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withZeroReference,createPoseRig,readPose} from './pose.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const catalog=read('../eight-wing/catalog/undercarriage.json'),prior=read('./poses/zero-base-v2.json');
const request=read('./poses/zero-base-request-v3.json'),absolute=read('./poses/zero-base-before-skid-leveling-v3.json');
const oldReport=withRearLegSplay(withZeroReference(withRearSparUnits(catalog),prior,'ramp-down-base-2'));
const rawReport=withRearLegSplay(withRearSparUnits(catalog));
const a=createPoseRig(oldReport),b=createPoseRig(rawReport);
a.apply(readPose(oldReport,JSON.stringify(request)));b.apply(readPose(rawReport,JSON.stringify(absolute)));
for(const j of rawReport.joints){
 const am=a.nodes.get(j.id).matrixWorld.elements,bm=b.nodes.get(j.id).matrixWorld.elements;
 am.forEach((v,i)=>assert.ok(Math.abs(v-bm[i])<1e-12,`Request conversion changed ${j.id}`));
}
assert.equal(absolute.joints['B-R07'].value,-20.2);
assert.equal(absolute.joints['B-L07'].value,20.2);
console.log('PASS: supplied base-2-relative settings convert exactly to authored absolute transforms, including splay; only separate leveling adjustments change stance.');
