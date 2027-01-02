import * as THREE from '../wing-root/vendor/three.module.js';
import {catalogGeometry} from './mesh-components.js';
const vector=a=>new THREE.Vector3(...a);

function section(triangles,t){
  const points=[];
  for(const tri of triangles)for(const [a,b] of [[0,1],[1,2],[2,0]]){
    const p=tri[a],q=tri[b],delta=q[0]-p[0];
    if(Math.abs(delta)<1e-10){if(Math.abs(t-p[0])<1e-8)points.push(p,q);continue;}
    const u=(t-p[0])/delta;if(u>=-1e-8&&u<=1+1e-8)points.push([t,p[1]+u*(q[1]-p[1]),p[2]+u*(q[2]-p[2])]);
  }
  if(!points.length)return null;
  return {hMin:Math.min(...points.map(p=>p[1])),hMax:Math.max(...points.map(p=>p[1])),wMin:Math.min(...points.map(p=>p[2])),wMax:Math.max(...points.map(p=>p[2]))};
}
export function withFrontStrutSlides(catalog,data){
  const report=structuredClone(catalog),spec=id=>report.joints.find(j=>j.id===id);
  report.frontStrutSlides=[];
  for(const side of ['R','L']){
    const part=data.parts.find(p=>p.name===`nose_gear_${side}`),entries=catalogGeometry(part,report.components.filter(c=>c.object===part.name)).entries;
    const points=component=>entries.find(e=>e.spec.component===component).ids.map(i=>part.positions.slice(i*3,i*3+3));
    const origin=vector(spec(`F-${side}03`).centerLocal),d=vector(spec(`F-${side}04`).centerLocal).sub(origin).normalize();
    const width=vector(spec(`F-${side}04`).manualControl.axis);width.addScaledVector(d,-width.dot(d)).normalize();
    const down=d.clone().cross(width).normalize();if(down.y>0)down.negate();
    const body=entries.find(e=>e.spec.component===2),triangles=[];
    for(let i=0;i<body.indices.length;i+=3)triangles.push(body.indices.slice(i,i+3).map(id=>{const p=vector(part.positions.slice(id*3,id*3+3)).sub(origin);return [p.dot(d),p.dot(down),p.dot(width)];}));
    const ts=triangles.flat().map(p=>p[0]),min=Math.min(...ts)+.1,max=Math.max(...ts)-.1,profile=[];
    for(let i=0;i<=128;i++){
      const t=min+(max-min)*i/128,b=section(triangles,t);if(!b)continue;
      // Positive h points toward the underside: 2/3 of the way down places
      // the rail inside the lower third, with the width centered in the case.
      profile.push([t,b.hMin+(b.hMax-b.hMin)*2/3,(b.wMin+b.wMax)/2]);
    }
    for(const [lo,hi,component,hardware] of [['06','07',6,[7,8]],['08','09',9,[]]]){
      const lower=spec(`F-${side}${lo}`),upper=spec(`F-${side}${hi}`),a=vector(lower.centerLocal),b=vector(upper.centerLocal),axis=b.clone().sub(a).normalize(),length=a.distanceTo(b);
      const rodHead=points(component).filter(p=>vector(p).sub(a).dot(axis)>=length-.04).map(p=>vector(p).sub(b).toArray());
      report.frontStrutSlides.push({side,lower:lower.id,upper:upper.id,main:`F-${side}03`,object:part.name,component,
        direction:d.toArray(),down:down.toArray(),width:width.toArray(),
        // The aft brace rises toward the root along its own curved internal rail.
        // Its ankleward end shares the lower-third starting height.
        profile:lo==='08'?profile.map(([t,,w])=>{const bounds=section(triangles,t),u=(t-min)/(max-min);return [t,bounds.hMin+(bounds.hMax-bounds.hMin)*(2/3-.3*(1-u)**2),w];}):profile,triangles,
        length,lowerSource:a.toArray(),rodVector:b.sub(a).toArray(),rodHead,
        pinPoints:hardware.flatMap(c=>points(c)).map(p=>vector(p).sub(vector(upper.centerLocal)).toArray())});
    }
  }
  report.poseRig.frontUpperSeatsOnStrut=true;
  return report;
}
function railPoint(c,row){return vector(c.direction).multiplyScalar(row[0]).addScaledVector(vector(c.down),row[1]).addScaledVector(vector(c.width),row[2]);}
function solveRail(c,lower){
  const roots=[];let nearest;
  for(let i=1;i<c.profile.length;i++){
    const a=railPoint(c,c.profile[i-1]),delta=railPoint(c,c.profile[i]).sub(a),rel=a.clone().sub(lower),aa=delta.lengthSq(),bb=2*rel.dot(delta),cc=rel.lengthSq()-c.length*c.length,disc=bb*bb-4*aa*cc;
    if(disc>=0)for(const u of [(-bb-Math.sqrt(disc))/(2*aa),(-bb+Math.sqrt(disc))/(2*aa)])if(u>=-1e-8&&u<=1+1e-8)roots.push({point:a.clone().addScaledVector(delta,u),t:c.profile[i-1][0]+(c.profile[i][0]-c.profile[i-1][0])*u,fixedLength:true});
    const u=THREE.MathUtils.clamp(-rel.dot(delta)/aa,0,1),point=a.clone().addScaledVector(delta,u),distance=point.distanceToSquared(lower);
    if(!nearest||distance<nearest.distance)nearest={point,t:c.profile[i-1][0]+(c.profile[i][0]-c.profile[i-1][0])*u,distance,fixedLength:false};
  }
  // The upper/rootward solution is stable through a fold. If the diagonal
  // actuator cannot reach at its retracted length, telescope its shaft only.
  return roots.length?roots.sort((a,b)=>a.t-b.t)[0]:nearest;
}
export function createFrontStrutSlideRig(report,nodes){
  const configs=report.frontStrutSlides??[],rodParents=new Map(),bindings=new Map(),measurements=[];
  for(const c of configs){const pivot=new THREE.Group();pivot.name=`Internal-rail linkage ${c.lower}`;nodes.get(c.lower).add(pivot);rodParents.set(`${c.object}/${c.component}`,pivot);}
  function bind(mesh,component){
    const key=`${component.object}/${component.component}`;if(!rodParents.has(key))return;
    bindings.set(key,{mesh,original:mesh.geometry.attributes.position.array.slice(),ids:[...new Set(mesh.geometry.index.array)],extension:NaN});
  }
  function apply(){
    measurements.length=0;
    for(const c of configs){
      const main=nodes.get(c.main),lower=nodes.get(c.lower),upper=nodes.get(c.upper),key=`${c.object}/${c.component}`,rod=rodParents.get(key);
      const inverse=main.matrixWorld.clone().invert(),lowerPoint=lower.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse),solution=solveRail(c,lowerPoint);
      const source=vector(c.rodVector),length=solution.point.distanceTo(lowerPoint),extension=length-c.length;
      const world=solution.point.clone().applyMatrix4(main.matrixWorld),local=world.applyMatrix4(lower.matrixWorld.clone().invert());
      rod.quaternion.setFromUnitVectors(source.clone().normalize(),local.clone().normalize());
      upper.position.copy(local);upper.quaternion.copy(lower.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(main.getWorldQuaternion(new THREE.Quaternion()));
      const binding=bindings.get(key);
      if(binding&&(Math.abs(extension-binding.extension)>1e-8||Number.isNaN(binding.extension))){
        const position=binding.mesh.geometry.attributes.position,axis=source.clone().normalize(),base=vector(c.lowerSource);
        for(const id of binding.ids){const p=vector(Array.from(binding.original.slice(id*3,id*3+3))),s=p.clone().sub(base).dot(axis),blend=THREE.MathUtils.clamp((s/c.length-.25)/.5,0,1);p.addScaledVector(axis,extension*blend);position.setXYZ(id,p.x,p.y,p.z);}
        position.needsUpdate=true;binding.mesh.geometry.computeBoundingBox();binding.mesh.geometry.computeBoundingSphere();binding.extension=extension;
      }
      rod.updateWorldMatrix(true,false);
      const q=main.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(rod.getWorldQuaternion(new THREE.Quaternion()));
      let headMargin=Infinity;
      for(const [points,rotate] of [[c.pinPoints,false],[c.rodHead,true]])for(const p of points){
        const point=vector(p);if(rotate)point.applyQuaternion(q);point.add(solution.point);
        const t=point.dot(vector(c.direction)),h=point.dot(vector(c.down)),w=point.dot(vector(c.width)),bounds=section(c.triangles,t);
        if(!bounds){headMargin=-Infinity;continue;}
        headMargin=Math.min(headMargin,h-bounds.hMin,bounds.hMax-h,w-bounds.wMin,bounds.wMax-w);
      }
      measurements.push({joint:c.lower,side:c.side,fixedLength:solution.fixedLength,travelM:solution.t*report.frame.metresPerLocalUnit,
        extensionM:extension*report.frame.metresPerLocalUnit,headMarginM:headMargin*report.frame.metresPerLocalUnit});
    }
  }
  return {apply,bind,rodParents,measurements};
}
