import * as THREE from '../wing-root/vendor/three.module.js';
import { createEightWings } from './assembly.js';

// Share the finished prototype buffers across all eight wings. The native
// WR-01 root/housings stay on the ball; the authored arm follows the real hinge.
// Merge its small detail meshes by rigid frame to avoid 53 draw calls per wing.
export function compileWr02Prototype(original,prototype){
  const batches=original.batches.map((batch,i)=>({moving:batch.moving,geometry:prototype.children[i].geometry,material:prototype.children[i].material}));
  for(const moving of [false,true]){
    const meshes=prototype.children.slice(original.batches.length).filter(m=>(m.userData.mountRole!=='housing')===moving);
    if(!meshes.length)continue;
    const positions=[],normals=[],uv=[],indices=[];
    for(const mesh of meshes){
      const g=mesh.geometry,offset=positions.length/3;
      for(const v of g.attributes.position.array)positions.push(v);for(const v of g.attributes.normal.array)normals.push(v);for(const v of g.attributes.uv.array)uv.push(v);
      for(const i of g.index.array)indices.push(i+offset);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setAttribute('uv1',geometry.attributes.uv);geometry.setIndex(indices);geometry.computeBoundingBox();geometry.computeBoundingSphere();
    batches.push({moving,geometry,material:meshes[0].material});
  }
  return {batches,variant:'WR-02'};
}

// +Z is south/aft in this scene (nose points north/-Z). All distances here are
// uncalibrated CAD units; one shared parent supplies the physical metre scale.
export function createWr02Aircraft(airframe,metadata,original,comparison,calibration,groundY){
  const compiled=compileWr02Prototype(original,comparison.wr02),assembly=createEightWings(metadata,compiled);
  assembly.group.name='Eight WR-02 wing assemblies';
  const body=airframe.clone(true),group=new THREE.Group();group.name='EW-02 / grounded WR-02 ornithopter';group.add(body,assembly.group);
  body.updateMatrixWorld(true);group.updateMatrixWorld(true);
  const bodyFloor=new THREE.Box3().setFromObject(body).min.y;
  group.position.y=groundY-bodyFloor;
  const wingSetBounds=new THREE.Box3().setFromObject(comparison.group),aircraftBounds=new THREE.Box3().setFromObject(group);
  group.position.z=wingSetBounds.max.z+4/calibration.metresPerUnit-aircraftBounds.min.z;
  group.updateMatrixWorld(true);
  return {group,body,assembly,compiled,gapM:4,bounds:()=>new THREE.Box3().setFromObject(group)};
}
