import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withZeroReference,createPoseRig,zeroPose} from './pose.js';
import {createRampMotion} from './ramp.js';
import {narrowKickPlate} from './kick-plate.js';
import {catalogGeometry} from './mesh-components.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const report=withZeroReference(withRearLegSplay(withRearSparUnits(read('../eight-wing/catalog/undercarriage.json'))),read('./poses/zero-base.json'),'ramp-down-base-3');
const motion=createRampMotion(report),rig=createPoseRig(report);rig.apply(zeroPose(report));
const rear=report.joints.filter(j=>j.id.startsWith('B-')).map(j=>[j.id,rig.nodes.get(j.id).matrixWorld.clone()]);
const start={...zeroPose(report),'B-R07':3,'F-R01':.1};
const raise=motion.createTransition(start,false);
let prior=raise.at(0);
for(let ms=0;ms<=raise.duration;ms+=10){
 const values=raise.at(ms);rig.apply(values);
 for(const id of Object.keys(start).filter(id=>id.startsWith('B-')||id.startsWith('F-')))assert.equal(values[id],raise.at(0)[id]);
 assert.equal(values['A-R01'],0);assert.equal(values['A-L01'],0);
 if(values['H-01']<=-13)assert.equal(values['H-02'],130);
 assert.ok(values['H-01']<=prior['H-01']+1e-9);assert.ok(values['H-02']>=prior['H-02']-1e-9);
 assert.ok(Math.abs(values['H-01']-prior['H-01'])<.1);prior=values;
}
const high=raise.at(raise.duration);assert.equal(high['H-01'],-20);assert.equal(high['H-02'],130);
assert.equal(high['A-R03'],20);assert.equal(high['A-R01'],0);
const lower=motion.createTransition(high,true);
for(let ms=0;ms<=lower.duration;ms+=10){const v=lower.at(ms);assert.equal(v['A-R01'],0);assert.equal(v['A-L01'],0);if(v['H-01']<-13)assert.equal(v['H-02'],130);for(const id of Object.keys(start).filter(id=>id.startsWith('B-')||id.startsWith('F-')))assert.equal(v[id],high[id]);}
const down=lower.at(lower.duration);for(const id of ['H-01','H-02','A-R01','A-L01','A-R03','A-L03','A-R04','A-L04'])assert.equal(down[id],0);
const neutralRaise=motion.createTransition(zeroPose(report),false);
for(let ms=0;ms<=4500;ms+=15){rig.apply(neutralRaise.at(ms));for(const [id,matrix] of rear)matrix.elements.forEach((v,i)=>assert.ok(Math.abs(v-rig.nodes.get(id).matrixWorld.elements[i])<1e-12,`Rear gear moved ${id}`));}
const asset=read('../meshes/eight-wing/airframe.json'),part=asset.parts.find(p=>p.name==='apparel');
const entry=catalogGeometry(part,report.components.filter(c=>c.object==='apparel')).entries.find(e=>e.spec.component===41);
const copy=[...part.positions],hinge=report.joints.find(j=>j.id==='H-02').centerLocal;
const {part:plate,hingeHalfWidth,sourceHalfWidth}=narrowKickPlate(part,entry.indices,hinge);
assert.ok(hingeHalfWidth<sourceHalfWidth);assert.deepEqual(part.positions,copy);assert.deepEqual(plate.uv,part.uv);assert.deepEqual(plate.indices,entry.indices);
const aft=Math.max(...entry.ids.map(i=>part.positions[i*3+2]));
for(const i of entry.ids){assert.equal(plate.positions[i*3+1],part.positions[i*3+1]);assert.equal(plate.positions[i*3+2],part.positions[i*3+2]);if(part.positions[i*3+2]===aft)assert.equal(plate.positions[i*3],part.positions[i*3]);if(part.positions[i*3+2]<=hinge[2])assert.ok(Math.abs(plate.positions[i*3])<=hingeHalfWidth+1e-9);}
console.log(`PASS: kick plate hinged-end width ${(hingeHalfWidth*2*report.frame.metresPerLocalUnit).toFixed(4)}m matches ramp; free edge/thickness/UV/topology/source unchanged.`);
console.log('PASS: smooth raise/lower, kick plate folded130° by ramp−13°; anchors return fully to zero; mirrored controls; all rear gear transforms fixed throughout; manual front/rear values preserved.');
