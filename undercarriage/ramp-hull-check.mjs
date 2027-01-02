import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import * as THREE from '../wing-root/vendor/three.module.js';
import {splitRampHull,flangeReferenceDegrees} from './ramp-hull.js';
import {catalogGeometry} from './mesh-components.js';
import {withRearSparUnits,rearSparReferenceDegrees} from './rear-spar-units.js';
import {createPoseRig,zeroPose} from './pose.js';
const assetBytes=fs.readFileSync(new URL('../meshes/eight-wing/airframe.json',import.meta.url));
const asset=JSON.parse(assetBytes),report=JSON.parse(fs.readFileSync(new URL('../eight-wing/catalog/undercarriage.json',import.meta.url)));
assert.equal(crypto.createHash('sha256').update(assetBytes).digest('hex'),report.preparedAssetSha256);
const part=asset.parts.find(p=>p.name==='apparel'),spec=report.components.find(c=>c.object==='apparel'&&c.component===0),original=JSON.stringify(part);
const {ramp,flanges}=splitRampHull(part,spec.triangleIndices);
assert.equal(JSON.stringify(part),original,'Source positions/normals/UV/index buffers mutated');
const v=a=>new THREE.Vector3(...a),area=(a,b,c)=>v(b).sub(v(a)).cross(v(c).sub(v(a))).length()/2;
const sourceAreas=new Map(),actualAreas=new Map();
for(const id of spec.triangleIndices){const tri=part.indices.slice(id*3,id*3+3).map(i=>part.positions.slice(i*3,i*3+3));sourceAreas.set(id,area(...tri));}
for(const mesh of [ramp,flanges]){
  assert.ok(mesh.indices.length>0);assert.ok(mesh.capTriangles>0);
  assert.equal(mesh.positions.length,mesh.normals.length);assert.equal(mesh.uv.length,mesh.positions.length/3*2);
  assert.ok([...mesh.positions,...mesh.normals,...mesh.uv].every(Number.isFinite));
  for(let i=0;i<mesh.sourceTriangles.length;i++){
    const id=mesh.sourceTriangles[i],tri=[0,1,2].map(j=>mesh.positions.slice((i*3+j)*3,(i*3+j+1)*3));
    assert.ok(area(...tri)>1e-13,'Degenerate triangle');
    if(id===null)continue;
    assert.ok(sourceAreas.has(id),'A kick-plate or unrelated source face was consumed');
    actualAreas.set(id,(actualAreas.get(id)??0)+area(...tri));
    const indices=part.indices.slice(id*3,id*3+3),a=v(part.positions.slice(indices[0]*3,indices[0]*3+3));
    const b=v(part.positions.slice(indices[1]*3,indices[1]*3+3)).sub(a),c=v(part.positions.slice(indices[2]*3,indices[2]*3+3)).sub(a);
    const bb=b.dot(b),bc=b.dot(c),cc=c.dot(c),det=bb*cc-bc*bc;
    for(let j=0;j<3;j++){
      const p=v(tri[j]).sub(a),pb=p.dot(b),pc=p.dot(c),beta=(cc*pb-bc*pc)/det,gamma=(bb*pc-bc*pb)/det,alpha=1-beta-gamma;
      assert.ok(Math.min(alpha,beta,gamma)>-1e-7,'New surface vertex outside its source triangle');
      for(let axis=0;axis<2;axis++){
        const expected=alpha*part.uv[indices[0]*2+axis]+beta*part.uv[indices[1]*2+axis]+gamma*part.uv[indices[2]*2+axis];
        assert.ok(Math.abs(mesh.uv[(i*3+j)*2+axis]-expected)<1e-7,'Source texture coordinates lost');
      }
    }
  }
}
assert.equal(actualAreas.size,sourceAreas.size);
for(const [id,expected] of sourceAreas)assert.ok(Math.abs(actualAreas.get(id)-expected)<1e-9,`Missing or duplicated source surface ${id}`);
const sourceComponents=catalogGeometry(part,report.components.filter(c=>c.object==='apparel')).entries;
for(const id of [3,4]){
  const spar=sourceComponents.find(e=>e.spec.component===id),inside=Math.min(...spar.ids.map(i=>Math.abs(part.positions[i*3])));
  assert.ok(ramp.positions.every((x,i)=>i%3!==0||Math.abs(x)<=inside-.004999),'Ramp does not fit between the fixed spars');
}
assert.equal(flangeReferenceDegrees,rearSparReferenceDegrees);
const fixed=withRearSparUnits(report,asset),rig=createPoseRig(fixed),kick=sourceComponents.find(e=>e.spec.component===41);
const sourceKick=report.components.find(c=>c.object==='apparel'&&c.component===41);
assert.equal(sourceKick.triangleIndices.length,30);assert.ok(kick.ids.length>0);
for(const angle of [-20,0,20]){
  rig.apply({...zeroPose(fixed),'H-01':angle});
  for(const id of ['H-02','A-R01','A-L01','A-R03','A-L03']){
    let node=rig.nodes.get(id),found=false;while(node){if(node===rig.nodes.get('H-01'))found=true;node=node.parent;}
    assert.ok(found,`${id} detached from ramp`);
  }
}
console.log(`PASS: ${sourceAreas.size} source faces conserved without alteration/loss; UV interpolation; finite capped cut surfaces (${ramp.indices.length/3} hull / ${flanges.indices.length/3} flanges); 5mm source-frame clearance between the two-cutout spars; kick plate, tail hook and spikes remain ramp-borne.`);

assert.equal(ramp.aftEndCapTriangles,4,'Ramp aft end should have two closed face bands');
// Every pre-existing aft-end edge now has a matching cap edge. Ignore forward
// cut-seam T junctions; this checks the actual exposed end, including its bend.
const edges=new Map(),key=p=>p.map(v=>v.toFixed(6)).join(',');
for(let i=0;i<ramp.positions.length;i+=9){
 const p=[0,1,2].map(j=>ramp.positions.slice(i+j*3,i+j*3+3));
 for(let j=0;j<3;j++){const a=p[j],b=p[(j+1)%3];if(a[2]<4.017811-1e-7||b[2]<4.017811-1e-7)continue;
  const id=[key(a),key(b)].sort().join('|');edges.set(id,(edges.get(id)??0)+1);
 }
}
assert.ok([...edges.values()].every(count=>count===2),'Ramp end still has an open or overlapping edge');
console.log('PASS: exposed aft end capped across its full six-edge contour, with correct two-band curvature and no remaining open end edges.');
