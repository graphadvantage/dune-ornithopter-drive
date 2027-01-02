import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from '../wing-root/vendor/three.module.js';
import {catalogGeometry} from './mesh-components.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withRearSparUnits} from './rear-spar-units.js';
import {withZeroReference,createPoseRig,zeroPose} from './pose.js';
const base=new URL('../',import.meta.url);
const read=path=>JSON.parse(fs.readFileSync(new URL(path,base)));
const catalog=read('eight-wing/catalog/undercarriage.json'),saved=read('undercarriage/poses/zero-base.json');
const report=withZeroReference(withRearLegSplay(withRearSparUnits(catalog)),saved,'ramp-down-base-3'),rig=createPoseRig(report),scale=report.frame.metresPerLocalUnit;
const data=read('meshes/eight-wing/airframe.json'),part=data.parts.find(p=>p.name==='Back_Gear');
const shoes=catalogGeometry(part,report.components.filter(c=>c.object==='Back_Gear')).entries.filter(e=>e.spec.component<2).map(e=>{
 const center=new T.Vector3(...report.joints.find(j=>j.id===e.spec.motionOwner).centerLocal),points=e.ids.map(i=>new T.Vector3(...part.positions.slice(i*3,i*3+3)).sub(center));
 const faces=[];
 for(let i=0;i<e.indices.length;i+=3){const [a,b,c]=e.indices.slice(i,i+3).map(i=>new T.Vector3(...part.positions.slice(i*3,i*3+3)));const n=b.clone().sub(a).cross(c.clone().sub(a)),area=n.length()/2;n.normalize();if(n.y<-.999&&area>.05)faces.push({n,area});}
 const normal=faces.reduce((n,f)=>n.addScaledVector(f.n,f.area),new T.Vector3()).normalize();
 return {id:e.spec.motionOwner,points,normal};
});
const floor=Math.min(...report.components.map(c=>c.boundsM[0][1])),ids=['B-R03','B-R04','B-R05','B-R06'];
function measure(x){const pose=zeroPose(report);ids.forEach((id,i)=>pose[id]=x[i]);rig.apply(pose);return shoes.map(s=>{const m=rig.nodes.get(s.id).matrixWorld,n=s.normal.clone().transformDirection(m);return {id:s.id,n:n.toArray(),height:Math.min(...s.points.map(p=>p.clone().applyMatrix4(m).y*scale))};});}

const measurements=measure([0,0,0,0]);
for(const shoe of measurements){
 const tilt=T.MathUtils.radToDeg(Math.acos(-shoe.n[1]));
 assert.ok(tilt<.03,`${shoe.id} contact pad tilt ${tilt}`);
 assert.ok(Math.abs(shoe.height-floor)<.0001,`${shoe.id} ground error ${shoe.height-floor}`);
 console.log(`${shoe.id}: pad tilt ${tilt.toFixed(5)} degrees, ground error ${((shoe.height-floor)*1000).toFixed(4)} mm`);
}
const prior=read('undercarriage/poses/zero-base-before-skid-leveling-v3.json');
for(const [id,setting] of Object.entries(saved.joints)){
 if(!/^B-[RL]0[3-6]$/.test(id))assert.deepEqual(setting,prior.joints[id],`Unrelated joint changed: ${id}`);
}
for(const id of ids)assert.equal(saved.joints[id].value,saved.joints[id.replace('-R','-L')].value);
console.log('PASS: rear skid contact tolerances, symmetric controls, unchanged B01/B02 mounts and unrelated joint settings.');
