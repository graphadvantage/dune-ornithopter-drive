import * as THREE from '../wing-root/vendor/three.module.js';

// Fair shading across duplicated UV/triangle vertices without welding away
// texture seams or rounding the mount's deliberate sharp edges. Positions,
// indices and UVs stay unchanged. Restrict native batches to the tongue only.
export function smoothMountNormals(geometry,range={}){
  const p=geometry.attributes.position,n=geometry.attributes.normal,ix=geometry.index;
  const first=range.newIndexStart||0,end=first+(range.indexCount??ix.count),groups=new Map(),vertices=new Set();
  const key=k=>[p.getX(k),p.getY(k),p.getZ(k)].map(v=>v.toFixed(6)).join(',');
  for(let i=first;i<end;i+=3){
    const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],v=ids.map(k=>new THREE.Vector3().fromBufferAttribute(p,k));
    const face=new THREE.Vector3().subVectors(v[1],v[0]).cross(new THREE.Vector3().subVectors(v[2],v[0]));if(face.lengthSq()<1e-20)continue;face.normalize();
    for(let j=0;j<3;j++){
      const k=ids[j],a=new THREE.Vector3().subVectors(v[(j+1)%3],v[j]),b=new THREE.Vector3().subVectors(v[(j+2)%3],v[j]);
      const angle=a.angleTo(b),id=key(k);if(!groups.has(id))groups.set(id,[]);groups.get(id).push({face,angle});vertices.add(k);
    }
  }
  const threshold=Math.cos(50*Math.PI/180),original=n.array.slice();
  for(const k of vertices){
    const reference=new THREE.Vector3().fromArray(original,k*3),sum=new THREE.Vector3();
    for(const {face,angle}of groups.get(key(k)))if(reference.dot(face)>threshold)sum.addScaledVector(face,angle);
    if(sum.lengthSq()>1e-20){sum.normalize();n.setXYZ(k,sum.x,sum.y,sum.z);}
  }
  n.needsUpdate=true;
}
