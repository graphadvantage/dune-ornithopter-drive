import * as THREE from '../wing-root/vendor/three.module.js';
import { surfaceTree,surfacesIntersect } from './surfaces.js';

const axes0=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)];
export function orientedBox(box,matrix,name='',sphere=null,positions=null) {
  const center=box.getCenter(new THREE.Vector3()).applyMatrix4(matrix);
  const half=box.getSize(new THREE.Vector3()).multiplyScalar(.5).toArray();
  const axes=axes0.map((v,i)=>{const a=v.clone().transformDirection(matrix);return a;});
  const bounds=new THREE.Box3().setFromCenterAndSize(center,new THREE.Vector3());
  const extent=new THREE.Vector3();
  for(let i=0;i<3;i++)extent.add(axes[i].clone().set(Math.abs(axes[i].x),Math.abs(axes[i].y),Math.abs(axes[i].z)).multiplyScalar(half[i]));
  bounds.min.copy(center).sub(extent);bounds.max.copy(center).add(extent);
  return {center,half,axes,bounds,name,sphere:sphere?.clone().applyMatrix4(matrix),positions,matrix};
}

// Separating-axis bound. Positive = certified separation of enclosing solids;
// negative = overlapping bounds (not proof of actual triangle intersection).
export function separation(a,b) {
  const delta=b.center.clone().sub(a.center),axes=[...a.axes,...b.axes];
  for(const u of a.axes)for(const v of b.axes){const axis=u.clone().cross(v);if(axis.lengthSq()>1e-12)axes.push(axis.normalize());}
  let gap=-Infinity;
  for(const axis of axes) {
    const radius=box=>box.axes.reduce((s,v,i)=>s+Math.abs(axis.dot(v))*box.half[i],0);
    gap=Math.max(gap,Math.abs(delta.dot(axis))-radius(a)-radius(b));
  }
  if(a.sphere&&b.sphere)gap=Math.max(gap,a.sphere.center.distanceTo(b.sphere.center)-a.sphere.radius-b.sphere.radius);
  // Rounded cowls can have intersecting boxes while their surfaces are clear.
  // Project their real vertices onto additional separating directions. This is
  // a conservative convex-hull test, never a declaration based on sparse rays.
  if(gap<.02&&a.positions&&b.positions) {
    const directions=[delta.clone().normalize()];
    if(a.sphere&&b.sphere)directions.push(b.sphere.center.clone().sub(a.sphere.center).normalize());
    const projection=(shape,axis)=>{
      const e=shape.matrix.elements,v=shape.positions;
      const x=axis.x*e[0]+axis.y*e[1]+axis.z*e[2],y=axis.x*e[4]+axis.y*e[5]+axis.z*e[6],z=axis.x*e[8]+axis.y*e[9]+axis.z*e[10];
      const translation=axis.x*e[12]+axis.y*e[13]+axis.z*e[14];
      let min=Infinity,max=-Infinity;
      for(let i=0;i<v.count;i++){const d=v.getX(i)*x+v.getY(i)*y+v.getZ(i)*z+translation;min=Math.min(min,d);max=Math.max(max,d);}
      return [min,max];
    };
    for(const axis of directions){const x=projection(a,axis),y=projection(b,axis);gap=Math.max(gap,y[0]-x[1],x[0]-y[1]);}
  }
  return gap;
}

export function inspectClearance(assembly,bodyBox,steps=200,adapters=null,bodySurface=null) {
  let minimum=Infinity,closest=null;
  const trees=new Map();let surfaceChecks=0;
  const body=orientedBox(bodyBox,new THREE.Matrix4(),'Airframe + original ground-resting gear');
  body.tree=bodySurface;
  adapters?.updateMatrixWorld(true);
  const mounts=adapters?adapters.children.map(object=>{
    object.geometry.computeBoundingBox();object.geometry.computeBoundingSphere();
    return {index:object.userData.mountIndex,shape:orientedBox(object.geometry.boundingBox,object.matrixWorld,object.name,object.geometry.boundingSphere,object.geometry.attributes.position)};
  }):[];
  for(let step=0;step<=steps;step++) {
    assembly.setProgress(step/steps);
    const frames=assembly.wings.map(w=>assembly.compiled.proxies.map(p=>{
      const shape=orientedBox(p.box,new THREE.Matrix4().multiplyMatrices(p.moving?w.fold.matrixWorld:w.pin.matrixWorld,p.matrix),p.name,p.sphere,p.positions);
      shape.index=p.index;return shape;
    }));
    function pair(a,b,label) {
      // Cheap AABB lower bound first; only nearby bounds need all SAT axes.
      const gap=Math.max(b.bounds.min.x-a.bounds.max.x,a.bounds.min.x-b.bounds.max.x,
        b.bounds.min.y-a.bounds.max.y,a.bounds.min.y-b.bounds.max.y,
        b.bounds.min.z-a.bounds.max.z,a.bounds.min.z-b.bounds.max.z);
      if(gap>minimum)return;
      const distance=separation(a,b);
      if(distance<-.00001){
        const tree=shape=>{
          if(shape.tree)return shape.tree;
          if(!shape.positions)return null;
          if(!trees.has(shape.positions))trees.set(shape.positions,surfaceTree(shape.positions,shape.index));
          return trees.get(shape.positions);
        };
        const ta=tree(a),tb=tree(b);
        if(ta&&tb){
          surfaceChecks++;
          const relative=new THREE.Matrix4().copy(a.matrix).invert().multiply(b.matrix);
          if(!surfacesIntersect(ta,tb,relative)){minimum=0;return;}
        }
        const collision={progress:step/steps,label,a:a.name,b:b.name};
        const error=new Error(`Surface overlap: ${JSON.stringify(collision)}`);error.collision=collision;throw error;
      }
      if(distance<minimum){minimum=distance;closest={progress:step/steps,label,a:a.name,b:b.name};}
    }
    for(let i=0;i<frames.length;i++) {
      for(let p=0;p<frames[i].length;p++)if(assembly.compiled.proxies[p].moving)pair(frames[i][p],body,assembly.wings[i].mount.name);
      for(const mount of mounts)for(let p=0;p<frames[i].length;p++)
        if(mount.index!==i||assembly.compiled.proxies[p].moving)pair(frames[i][p],mount.shape,`${assembly.wings[i].mount.name} / mounts`);
      for(let j=i+1;j<frames.length;j++) {
        // Opposite-side assemblies have a clear corridor across the fuselage.
        for(const a of frames[i])for(const b of frames[j])pair(a,b,`${assembly.wings[i].mount.name} / ${assembly.wings[j].mount.name}`);
      }
    }
  }
  assembly.setProgress(0);return {steps:steps+1,minimum,closest,surfaceChecks};
}
