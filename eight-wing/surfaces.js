import * as THREE from '../wing-root/vendor/three.module.js';

export function surfaceTree(positions,index=null,matrix=new THREE.Matrix4()) {
  const triangles=[];const count=index?index.count:positions.count;
  for(let i=0;i<count;i+=3){
    const points=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(positions,index?index.getX(i+j):i+j).applyMatrix4(matrix));
    const box=new THREE.Box3().setFromPoints(points);triangles.push({points,box,center:box.getCenter(new THREE.Vector3())});
  }
  function build(items){
    const box=new THREE.Box3();for(const t of items)box.union(t.box);
    if(items.length<=10)return {box,triangles:items};
    const s=box.getSize(new THREE.Vector3()),axis=s.x>s.y&&s.x>s.z?'x':s.y>s.z?'y':'z';
    items.sort((a,b)=>a.center[axis]-b.center[axis]);const half=items.length>>1;
    return {box,children:[build(items.slice(0,half)),build(items.slice(half))]};
  }
  return build(triangles);
}

function triangleHit(a,b){
  const ray=new THREE.Ray(),point=new THREE.Vector3();
  for(const [edges,face] of [[a,b],[b,a]])for(let i=0;i<3;i++){
    const start=edges[i],end=edges[(i+1)%3],length=start.distanceTo(end);if(length<1e-12)continue;
    ray.set(start,new THREE.Vector3().subVectors(end,start).divideScalar(length));
    if(ray.intersectTriangle(...face,false,point)&&point.distanceTo(start)<=length+1e-8)return true;
  }
  // Coplanar contact / vertex contact, including degeneracies at facet edges.
  const triangle=new THREE.Triangle();
  for(const [points,face] of [[a,b],[b,a]]){
    triangle.set(...face);
    for(const p of points)if(triangle.closestPointToPoint(p,point).distanceToSquared(p)<1e-16)return true;
  }
  return false;
}

// Transform tree B into A's coordinate frame lazily. Caches are per pose.
export function surfacesIntersect(a,b,bToA=new THREE.Matrix4()) {
  const cache=new Map();
  function transformed(node){
    if(!cache.has(node))cache.set(node,{box:node.box.clone().applyMatrix4(bToA),
      triangles:node.triangles?.map(t=>{const points=t.points.map(p=>p.clone().applyMatrix4(bToA));return {points,box:new THREE.Box3().setFromPoints(points)};})});
    return cache.get(node);
  }
  function visit(x,y){
    const other=transformed(y);if(!x.box.intersectsBox(other.box))return false;
    if(x.triangles&&y.triangles){for(const ta of x.triangles)for(const tb of other.triangles)
      if(ta.box.intersectsBox(tb.box)&&triangleHit(ta.points,tb.points))return true;return false;}
    if(y.children&&(!x.children||other.box.getSize(new THREE.Vector3()).lengthSq()>x.box.getSize(new THREE.Vector3()).lengthSq()))
      return y.children.some(child=>visit(x,child));
    return x.children.some(child=>visit(child,y));
  }
  return visit(a,b);
}
