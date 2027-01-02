import * as THREE from '../wing-root/vendor/three.module.js';

// Subdivision keeps a welded skin for fair normals; split only UV seams after
// shaping, carrying the purchased atlas coordinates along each original face.
export function skinWithAuthoredUVs(geometry,faces,faceUVs){
  const positions=[],normals=[],uv=[],indices=[],lookup=new Map(),p=geometry.attributes.position,n=geometry.attributes.normal;
  const pointKey=v=>[p.getX(v),p.getY(v),p.getZ(v)].map(n=>n.toFixed(8)).join(','),seenFaces=new Set();
  for(let i=0;i<faces.length;i++){
    // The authored perimeter has bevel facets. Mapping both to the tested
    // section can collapse their duplicate edges; do not retain zero-area fins.
    const keys=faces[i].map(pointKey),faceKey=[...keys].sort().join('|');
    if(new Set(keys).size<3||seenFaces.has(faceKey))continue;
    seenFaces.add(faceKey);
    for(let j=0;j<3;j++){
    const v=faces[i][j],[u,w]=faceUVs[i][j],key=`${v}:${u.toFixed(9)}:${w.toFixed(9)}`;
    if(!lookup.has(key)){
      lookup.set(key,positions.length/3);positions.push(p.getX(v),p.getY(v),p.getZ(v));normals.push(n.getX(v),n.getY(v),n.getZ(v));uv.push(u,w);
    }
    indices.push(lookup.get(key));
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('uv1',g.attributes.uv);g.setIndex(indices);g.computeBoundingBox();g.computeBoundingSphere();return g;
}

// Reproject the atlas onto our unchanged ball/cowl. Use one source chart per
// target triangle, with independent corners, so no face interpolates across a
// disconnected atlas island. Positions and normals are copied unchanged.
function projectedRootUVs(geometry,parts,pin){
  const source=[];
  for(const part of parts)for(let i=0;i<part.indices.length;i+=3){
    const ids=part.indices.slice(i,i+3),vertices=ids.map(k=>new THREE.Vector3(...part.positions.slice(k*3,k*3+3)));
    source.push({triangle:new THREE.Triangle(...vertices),uv:ids.map(k=>new THREE.Vector2(...part.uv.slice(k*2,k*2+2)))});
  }
  const g=geometry.index?geometry.toNonIndexed():geometry.clone(),p=g.attributes.position,uv=[],point=new THREE.Vector3(),closest=new THREE.Vector3(),bary=new THREE.Vector3();
  const corners=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  for(let i=0;i<p.count;i+=3){
    for(let j=0;j<3;j++)corners[j].fromBufferAttribute(p,i+j).x+=pin;
    point.copy(corners[0]).add(corners[1]).add(corners[2]).multiplyScalar(1/3);
    let best=null,distance=Infinity;
    for(const candidate of source){candidate.triangle.closestPointToPoint(point,closest);const d=closest.distanceToSquared(point);if(d<distance){distance=d;best=candidate;}}
    for(const corner of corners){
      best.triangle.closestPointToPoint(corner,closest);best.triangle.getBarycoord(closest,bary);
      uv.push(best.uv[0].x*bary.x+best.uv[1].x*bary.y+best.uv[2].x*bary.z,best.uv[0].y*bary.x+best.uv[1].y*bary.y+best.uv[2].y*bary.z);
    }
  }
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('uv1',g.attributes.uv);g.computeBoundingBox();g.computeBoundingSphere();return g;
}
const exteriorRoot=part=>!part.name.startsWith('Bleed')&&(part.ancestors.some(n=>['Drive ball','Flared root cowl','Vertical folding pin','Root clevis on the ball'].includes(n))||['Root tongue','Upper eye plate','Lower eye plate','Root transition shoulder'].includes(part.name));
export function textureWr02Root(wr02,compiled,reference,frame,retainedParts,pin){
  const sourceParts=frame.parts([...reference.rootParts,...reference.mountParts]);
  for(let bi=0;bi<compiled.batches.length;bi++){
    const parts=retainedParts.filter(p=>p.batch===bi);
    if(!parts.some(exteriorRoot))continue;
    const mesh=wr02.children[bi],old=mesh.geometry,g=projectedRootUVs(old,sourceParts,pin),original=mesh.material;
    g.clearGroups();
    for(const part of parts)g.addGroup(part.newIndexStart,part.indexCount,exteriorRoot(part)?0:1);
    mesh.material=[reference.materials.int.clone(),original];mesh.geometry=g;mesh.userData.authoredRootTexture=true;old.dispose();
  }
}
