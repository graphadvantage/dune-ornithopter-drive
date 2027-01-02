// Compare the posed, Float32 render geometry directly to the purchased OBJ,
// rather than treating the current prepared mesh or pivot catalog as the truth.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as THREE from '../wing-root/vendor/three.module.js';
import {catalogGeometry} from './mesh-components.js';
import {createPoseRig,zeroPose,poseSnapshot,readPose} from './pose.js';
const read=path=>fs.readFileSync(new URL(path,import.meta.url));
const report=JSON.parse(read('../eight-wing/catalog/undercarriage.json'));
const assetBytes=read('../meshes/eight-wing/airframe.json'),asset=JSON.parse(assetBytes);
const objBytes=read('../meshes/Ornithopter.obj');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
assert.equal(sha(objBytes),report.sources['Ornithopter.obj'].sha256,'Authored OBJ changed since catalog');
assert.equal(sha(assetBytes),report.preparedAssetSha256,'Prepared mesh changed since catalog');
const metres=report.frame.metresPerLocalUnit,sourceScale=asset.metadata.scale,datum=asset.metadata.datum;
const wanted=new Set(report.components.map(c=>c.object)),sourceVertices=[],objectVertices=new Map();let name='';
for(const line of objBytes.toString().split(/\r?\n/)){
  const f=line.trim().split(/\s+/);
  if(f[0]==='v')sourceVertices.push(f.slice(1,4).map(Number));
  else if(f[0]==='o'){name=f.slice(1).join(' ');if(wanted.has(name))objectVertices.set(name,new Set());}
  else if(f[0]==='f'&&wanted.has(name))for(const index of f.slice(1))objectVertices.get(name).add(Number(index.split('/')[0])-1);
}
const sourceCells=new Map(),cellSize=.00001,key=p=>p.map(x=>Math.round(x/cellSize)).join(',');
for(const [object,ids] of objectVertices){
  const cells=new Map();
  for(const i of ids){
    const [x,y,z]=sourceVertices[i],p=[-x*sourceScale,(y-datum[1])*sourceScale,(datum[2]-z)*sourceScale];
    const k=key(p);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(p);
  }
  sourceCells.set(object,cells);
}
function authoredPoint(object,p){
  const cells=sourceCells.get(object),at=p.map(x=>Math.round(x/cellSize));let nearest=null,distance=Infinity;
  for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
    for(const candidate of cells.get([at[0]+x,at[1]+y,at[2]+z].join(','))||[]){
      const d=Math.hypot(...p.map((v,i)=>v-candidate[i]));if(d<distance){nearest=candidate;distance=d;}
    }
  }
  assert.ok(nearest&&distance<cellSize/2,`No authored OBJ vertex matches ${object}: ${p}`);
  return new THREE.Vector3(...nearest).multiplyScalar(metres);
}
// Determine the actual indexed geometry attached to each cataloged component.
let rig=createPoseRig(report);rig.group.scale.setScalar(metres);
const attached=[],identity=new THREE.Quaternion();let vertexCount=0;
for(const part of asset.parts){
  const specs=report.components.filter(c=>c.object===part.name);
  if(!specs.length||part.name==='Fuz'&&part.material!=='fuz')continue;
  const {entries}=catalogGeometry(part,specs),positions=new THREE.Float32BufferAttribute(part.positions,3);
  for(const {spec,ids} of entries){
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',positions);
    const mesh=new THREE.Mesh(geometry);rig.attach(mesh,spec);
    const points=ids.map(i=>({local:new THREE.Vector3().fromBufferAttribute(positions,i),expected:authoredPoint(part.name,part.positions.slice(i*3,i*3+3))}));
    attached.push({spec,mesh,points});vertexCount+=points.length;
  }
}
assert.equal(attached.length,90);
let maxErrorM=0,checks=0;
function checkAuthored(label){
  rig.group.updateMatrixWorld(true);
  for(const {spec,mesh,points} of attached)for(const {local,expected} of points){
    const error=local.clone().applyMatrix4(mesh.matrixWorld).distanceTo(expected);maxErrorM=Math.max(maxErrorM,error);checks++;
    assert.ok(error<.000002,`${label}: ${spec.object}/${spec.component} differs from authored OBJ by ${error} m`);
  }
}
rig.apply(zeroPose(report));checkAuthored('Initial all-zero pose');
// Every pair is independently moved and returned to zero, including its mirror.
for(const pair of rig.controls){
  rig.setValue(pair.id,pair.joint.manualControl.kind==='prismatic'?.413:127.3);
  rig.setValue(pair.id,0);checkAuthored(`${pair.id} returned to zero`);
}
// Mixed histories cannot redefine any joint's zero, and Reset cannot accumulate
// rotation/translation error because it reapplies the immutable authored frame.
for(let cycle=0;cycle<5;cycle++){
  for(const [i,pair] of rig.controls.entries())rig.setValue(pair.id,pair.joint.manualControl.kind==='prismatic'?.271:(i%2?-1:1)*(19.7+i*3.1));
  rig.apply(zeroPose(report));checkAuthored(`Reset after mixed history ${cycle+1}`);
}
// Zero remains authored LOCAL neutral when a parent is moved. A child should
// follow its parent, not cancel the parent's movement to return to world rest.
for(const j of report.joints){
  const parent=j.manualControl.parent;if(parent==='airframe')continue;
  rig.apply(zeroPose(report));const p=report.joints.find(p=>p.id===parent);
  rig.setValue(parent,p.manualControl.kind==='prismatic'?.19:24.5);rig.setValue(j.id,0);
  const node=rig.nodes.get(j.id),expected=new THREE.Vector3(...j.centerLocal).sub(new THREE.Vector3(...p.centerLocal));
  assert.ok(node.position.distanceTo(expected)<1e-12,`${j.id} zero local offset`);
  assert.ok(Math.abs(node.quaternion.dot(identity))>1-1e-12,`${j.id} zero local rotation`);
}
// Persisting zeros and creating a fresh rig must produce exactly the same rest.
rig.apply(zeroPose(report));const saved=JSON.stringify(poseSnapshot(report,rig.values));
const fresh=createPoseRig(report);fresh.group.scale.setScalar(metres);fresh.apply(readPose(report,saved));
for(const {mesh,spec} of attached)fresh.attach(mesh,spec);rig=fresh;checkAuthored('Reload from saved zero pose');
console.log(`PASS: ${rig.controls.length} slider pairs, ${attached.length} components, ${vertexCount} render vertices matched directly to authored OBJ.`);
console.log(`PASS: independent return-to-zero, five mixed-history resets, parent-relative zero and fresh saved-zero reload (${checks} vertex comparisons).`);
console.log(`Maximum authored-coordinate difference: ${maxErrorM.toExponential(6)} m (${(maxErrorM*1000).toFixed(6)} mm), including Float32 rendering precision.`);
