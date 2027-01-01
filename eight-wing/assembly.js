import * as THREE from '../wing-root/vendor/three.module.js';
import { createWingAssembly } from '../wing-root/model.js';
import { rootMount } from '../wing-root/structure.js';
import { wingStowPose } from './stow-path.js';
import { pairKey } from './pair-overrides.js';

// Airframe coordinates: metres, Y up, nose -Z. Keep the approved WR-01 geometry.
export function mountLayout(metadata) {
  const ids = [['rotor003','rotor1'],['rotor004','rotor002'],['rotor005','rotor006'],['rotor007','rotor008']];
  return ids.flatMap(([right,left], station) => {
    return [[right,1,'Starboard'],[left,-1,'Port']].map(([source,side,name]) => ({
      name: `${name} ${station<2?'lower':'upper'} ${station%2?'aft':'forward'}`,
      source,side,position:metadata.sockets[source].exteriorSphere.center,
      rimCenter:metadata.sockets[source].rimCenter,seatOffset:-metadata.sockets[source].exteriorSphere.insertionDepth,
      exteriorSphere:metadata.sockets[source].exteriorSphere,
      axis:metadata.sockets[source].axis,cantDeg:metadata.sockets[source].cantDeg,
      openingRadius:metadata.sockets[source].openingRadius
    }));
  });
}

// Compile the factory's visible meshes into material batches in its two rigid
// frames. The meshes, UVs, normals, details and native articulation are retained;
// all eight instances share buffers/materials instead of rebuilding the CAD.
export function compileWing() {
  const source = createWingAssembly(); source.setExhaust(false);
  source.group.updateMatrixWorld(true);
  const buckets = new Map(), proxies = [];
  source.group.traverseVisible(object => {
    if (!object.isMesh) return;
    let moving=false;
    for(let p=object;p;p=p.parent) if(p===source.foldPivot) moving=true;
    const frame=moving?source.foldPivot:source.group;
    const relative=new THREE.Matrix4().copy(frame.matrixWorld).invert().multiply(object.matrixWorld);
    const key=`${moving?'wing':'root'}:${object.material.uuid}`;
    if(!buckets.has(key)) buckets.set(key,{moving,material:object.material,geometries:[]});
    const matrices=[];
    if(object.isInstancedMesh) for(let i=0;i<object.count;i++) {
      const m=new THREE.Matrix4();object.getMatrixAt(i,m);matrices.push(relative.clone().multiply(m));
    } else matrices.push(relative);
    for(const matrix of matrices) {
      const geometry=object.geometry.clone().applyMatrix4(matrix);
      // Provenance lets independent CAD prototypes replace an exterior part
      // without guessing from spatial bounds or removing internal hardware.
      const ancestors=[];for(let p=object;p;p=p.parent)ancestors.push(p.name);
      geometry.userData={...geometry.userData,part:{name:object.name,ancestors}};
      buckets.get(key).geometries.push(geometry);
      // Keep each part's own oriented bounds, rather than one enormous wing box.
      object.geometry.computeBoundingBox();
      object.geometry.computeBoundingSphere();
      proxies.push({name:object.name,moving,box:object.geometry.boundingBox.clone(),sphere:object.geometry.boundingSphere.clone(),positions:object.geometry.attributes.position,index:object.geometry.index,matrix:matrix.clone()});
    }
  });
  const batches=[...buckets.values()].map(bucket=>{
    const positions=[],normals=[],uv=[],indices=[],parts=[];
    for(const g of bucket.geometries) {
      const p=g.attributes.position,n=g.attributes.normal,t=g.attributes.uv,offset=positions.length/3;
      parts.push({...g.userData.part,vertexStart:offset,vertexCount:p.count,indexStart:indices.length,indexCount:g.index?g.index.count:p.count});
      positions.push(...p.array);normals.push(...n.array);
      if(t) uv.push(...t.array);else for(let i=0;i<p.count;i++)uv.push(0,0);
      if(g.index)for(const i of g.index.array)indices.push(i+offset);
      else for(let i=0;i<p.count;i++)indices.push(i+offset);
      g.dispose();
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    return {moving:bucket.moving,material:bucket.material,geometry,parts};
  });
  return {batches,proxies,source,area:source.area.planformM2};
}

export function createEightWings(metadata,compiled=compileWing()) {
  const group=new THREE.Group();group.name='Eight WR-01 wing assemblies';
  const wings=mountLayout(metadata).map(mount=>{
    const wrapper=new THREE.Group();wrapper.name=mount.name;
    wrapper.position.set(...mount.position);wrapper.scale.x=mount.side;group.add(wrapper);
    const x=new THREE.Vector3(...mount.axis).multiplyScalar(mount.side).normalize();
    const z=new THREE.Vector3(0,0,1).addScaledVector(x,-x.z).normalize();
    const y=new THREE.Vector3().crossVectors(z,x).normalize();
    wrapper.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
    const ball=new THREE.Group(),pin=new THREE.Group(),fold=new THREE.Group();
    wrapper.add(ball);ball.position.x=rootMount.pinReach;ball.add(pin);pin.add(fold);
    for(const batch of compiled.batches) {
      const mesh=new THREE.Mesh(batch.geometry,batch.material);mesh.name=`${mount.name} ${batch.moving?'blade':'root'}`;
      mesh.castShadow=mesh.receiveShadow=true;(batch.moving?fold:pin).add(mesh);
    }
    return {mount,wrapper,ball,pin,fold};
  });
  function setProgress(progress,overrides=null) {
    progress=THREE.MathUtils.clamp(progress,0,1);
    for(const w of wings) {
      const automatic=wingStowPose(progress,w.mount),manual=overrides?.[pairKey(w.mount)];
      const rotationDeg=manual?{x:manual.x,y:manual.y,z:manual.z}:{...automatic.rotationDeg};
      const pose={...automatic,ballDeg:-rotationDeg.z,yawDeg:rotationDeg.y,rotationDeg,manual:!!manual};w.pose=pose;
      w.pin.rotation.set(...['x','y','z'].map(axis=>THREE.MathUtils.degToRad(rotationDeg[axis])),'ZYX');
      w.pin.position.set(rootMount.pinReach,0,0).applyQuaternion(w.pin.quaternion).sub(new THREE.Vector3(rootMount.pinReach,0,0));
      w.fold.rotation.y=-THREE.MathUtils.degToRad(pose.foldDeg);
    }
    group.updateMatrixWorld(true);return {foldDeg:Math.max(...wings.map(w=>w.pose.foldDeg)),ballDeg:Math.max(...wings.map(w=>w.pose.ballDeg))};
  }
  setProgress(0);return {group,wings,setProgress,compiled};
}
