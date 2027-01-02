import * as THREE from '../wing-root/vendor/three.module.js';

// Exact closest points on two closed segments (including zero-length edges).
function segmentDistanceSq(p,q,a,b){
  const u=q.clone().sub(p),v=b.clone().sub(a),w=p.clone().sub(a),A=u.dot(u),B=u.dot(v),C=v.dot(v),D=u.dot(w),E=v.dot(w);
  let s=0,t=0;
  if(A<1e-20&&C<1e-20)return p.distanceToSquared(a);
  if(A<1e-20)t=THREE.MathUtils.clamp(E/C,0,1);
  else if(C<1e-20)s=THREE.MathUtils.clamp(-D/A,0,1);
  else {
    const det=A*C-B*B;s=det>1e-20?THREE.MathUtils.clamp((B*E-C*D)/det,0,1):0;t=(B*s+E)/C;
    if(t<0){t=0;s=THREE.MathUtils.clamp(-D/A,0,1);}else if(t>1){t=1;s=THREE.MathUtils.clamp((B-D)/A,0,1);}
  }
  return w.addScaledVector(u,s).addScaledVector(v,-t).lengthSq();
}
function triangleDistanceSq(a,b){
  const point=new THREE.Vector3(),ray=new THREE.Ray(),triangle=new THREE.Triangle();let distance=Infinity;
  for(const [edges,face]of[[a,b],[b,a]]){
    triangle.set(...face);
    for(let i=0;i<3;i++){
      const p=edges[i],q=edges[(i+1)%3],direction=q.clone().sub(p),length=direction.length();
      if(length>1e-12){ray.set(p,direction.divideScalar(length));if(ray.intersectTriangle(...face,false,point)&&point.distanceTo(p)<=length+1e-10)return 0;}
      const d=triangle.closestPointToPoint(p,point).distanceToSquared(p);if(Number.isFinite(d))distance=Math.min(distance,d);
    }
  }
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)distance=Math.min(distance,segmentDistanceSq(a[i],a[(i+1)%3],b[j],b[(j+1)%3]));
  return distance;
}

// Maximum displacement from the interval midpoint under the actual ball and pin
// rotations. Angle deltas bound both ends because the trajectory is monotone.
export function jointMotionBound(box,{moving,foldMid=0,foldDelta=0,ballDelta=0,yawDelta=0,rollDelta=0,pinReach=.74}){
  if(!foldDelta&&!ballDelta&&!yawDelta&&!rollDelta)return 0;
  const c=Math.cos(foldMid),s=Math.sin(foldMid);let foldRadius=0,ballRadius=0;
  for(let i=0;i<8;i++){
    const x=i&1?box.max.x:box.min.x,y=i&2?box.max.y:box.min.y,z=i&4?box.max.z:box.min.z;
    foldRadius=Math.max(foldRadius,Math.hypot(x,y,z));
    const bx=moving?c*x-s*z:x,bz=moving?s*x+c*z:z;
    ballRadius=Math.max(ballRadius,Math.hypot(bx+pinReach,y,bz));
  }
  return (moving?2*foldRadius*Math.sin(foldDelta/2):0)+2*ballRadius*(Math.sin(ballDelta/2)+Math.sin(yawDelta/2)+Math.sin(rollDelta/2));
}
export function sweptShape(tree,matrix,motion=null){
  matrix=matrix.clone();
  const cache=new Map();
  const get=node=>{
    if(!cache.has(node)){
      const displacement=motion?jointMotionBound(node.box,motion):0;
      cache.set(node,{box:node.box.clone().applyMatrix4(matrix),displacement,
        triangles:node.triangles?.map(t=>{const points=t.points.map(p=>p.clone().applyMatrix4(matrix));return {points,box:new THREE.Box3().setFromPoints(points)};})});
    }
    return cache.get(node);
  };
  return {tree,get,matrix,stationary:!motion||(!motion.ballDelta&&!motion.yawDelta&&!motion.rollDelta&&(!motion.moving||!motion.foldDelta))};
}

// A certificate covers the entire interval, not just the midpoint. BVH boxes
// are inflated by a bound on every vertex's rigid motion; close triangles must
// also stay farther apart than both motion bounds plus the required margin.
const staticCertificates=new WeakMap();
export function certifySweptPair(a,b,margin=0){
  let saved,key;
  if(a.stationary&&b.stationary){
    if(!staticCertificates.has(a.tree))staticCertificates.set(a.tree,new WeakMap());
    const second=staticCertificates.get(a.tree);if(!second.has(b.tree))second.set(b.tree,new Map());saved=second.get(b.tree);
    key=`${a.matrix.elements.join(',')}|${b.matrix.elements.join(',')}|${margin}`;if(saved.has(key))return saved.get(key);
  }
  function visit(x,y){
    const A=a.get(x),B=b.get(y),padding=A.displacement+B.displacement+margin;
    if(!A.box.clone().expandByScalar(padding).intersectsBox(B.box))return true;
    if(x.triangles&&y.triangles){
      for(const p of A.triangles)for(const q of B.triangles){
        if(!p.box.clone().expandByScalar(padding).intersectsBox(q.box))continue;
        if(triangleDistanceSq(p.points,q.points)<=padding*padding)return false;
      }
      return true;
    }
    if(y.children&&(!x.children||B.box.getSize(new THREE.Vector3()).lengthSq()>A.box.getSize(new THREE.Vector3()).lengthSq()))return y.children.every(child=>visit(x,child));
    return x.children.every(child=>visit(child,y));
  }
  const result=visit(a.tree,b.tree);if(saved)saved.set(key,result);return result;
}

export function surfaceClearance(a,b){
  let minimum=Infinity;
  const boxDistanceSq=(x,y)=>['x','y','z'].reduce((sum,axis)=>sum+Math.max(0,y.min[axis]-x.max[axis],x.min[axis]-y.max[axis])**2,0);
  function visit(x,y){
    const A=a.get(x),B=b.get(y);if(boxDistanceSq(A.box,B.box)>=minimum)return;
    if(x.triangles&&y.triangles){for(const p of A.triangles)for(const q of B.triangles)if(boxDistanceSq(p.box,q.box)<minimum)minimum=Math.min(minimum,triangleDistanceSq(p.points,q.points));return;}
    const pairs=y.children&&(!x.children||B.box.getSize(new THREE.Vector3()).lengthSq()>A.box.getSize(new THREE.Vector3()).lengthSq())?y.children.map(child=>[x,child]):x.children.map(child=>[child,y]);
    pairs.sort((p,q)=>boxDistanceSq(a.get(p[0]).box,b.get(p[1]).box)-boxDistanceSq(a.get(q[0]).box,b.get(q[1]).box));for(const pair of pairs)visit(...pair);
  }
  visit(a.tree,b.tree);return Math.sqrt(minimum);
}

export function certifySweptGround(shape,floor,margin=0){
  function visit(node){const state=shape.get(node);if(state.box.min.y-state.displacement>floor+margin)return true;
    if(node.children)return node.children.every(visit);
    return state.triangles.every(t=>t.points.every(p=>p.y-state.displacement>floor+margin));
  }
  return visit(shape.tree);
}
