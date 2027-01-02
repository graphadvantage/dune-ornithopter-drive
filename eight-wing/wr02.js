import * as THREE from '../wing-root/vendor/three.module.js';
import { bladeEnd,bladeStart,bladeStation,bladeHalf,bladeOffset,rootMount,slot } from '../wing-root/structure.js';
import { authoredProfile } from './authored-profile.js';
import { authoredFrame } from './authored-frame.js';
import { authoredRailCore } from './wr02-rail.js';
import { prepareWr02Mount } from './wr02-mount.js';
import { smoothMountNormals } from './mount-normals.js';
import { extendBladeRoot,insertionProfile } from './wr02-seat.js';
import { skinWithAuthoredUVs,textureWr02Root } from './authored-textures.js';

const clamp=THREE.MathUtils.clamp;
function interpolate(x,a,b){
  for(let i=1;i<a.length;i++)if(x<=a[i])return b[i-1]+(b[i]-b[i-1])*(x-a[i-1])/(a[i]-a[i-1]);
  return b.at(-1)+(x-a.at(-1))*(b.at(-1)-b.at(-2))/(a.at(-1)-a.at(-2));
}
// Conforming subdivision: every neighbour shares the same edge midpoint. X/Z
// stay on the authored triangles, including the rounded shoulder and slot ends.
function refine(profile){
  const vertices=profile.vertices.map(p=>[...p]);let faces=profile.indices.map((t,i)=>({t:[...t],uv:profile.faceUVs[i]}));
  for(let pass=0;pass<9;pass++){
    const mids=new Map(),key=(a,b)=>a<b?`${a}:${b}`:`${b}:${a}`;
    for(const {t} of faces)for(let i=0;i<3;i++){
      const a=t[i],b=t[(i+1)%3],p=vertices[a],q=vertices[b],k=key(a,b),transition=Math.min(p[0],q[0])<3.5||Math.max(p[0],q[0])>17.7;
      if(!mids.has(k)&&(Math.abs(p[0]-q[0])>(transition?.025:.18)||Math.abs(p[2]-q[2])>(transition?.005:.035))){mids.set(k,vertices.length);vertices.push(p.map((v,j)=>(v+q[j])/2));}
    }
    if(!mids.size)break;
    const next=[];
    for(const {t,uv} of faces){
      const m=t.map((a,i)=>mids.get(key(a,t[(i+1)%3]))),count=m.filter(v=>v!==undefined).length,chart=new Map(t.map((v,i)=>[v,uv[i]]));
      for(let i=0;i<3;i++)if(m[i]!==undefined)chart.set(m[i],uv[i].map((v,j)=>(v+uv[(i+1)%3][j])/2));
      const emit=(...triangles)=>{for(const t of triangles)next.push({t,uv:t.map(v=>chart.get(v))});};
      if(!count){emit(t);continue;}
      if(count===3){emit([t[0],m[0],m[2]],[m[0],t[1],m[1]],[m[2],m[1],t[2]],[m[0],m[1],m[2]]);continue;}
      if(count===1){const i=m.findIndex(v=>v!==undefined),a=t[i],b=t[(i+1)%3],c=t[(i+2)%3];emit([a,m[i],c],[m[i],b,c]);continue;}
      const i=m.findIndex((v,j)=>v!==undefined&&m[(j+2)%3]!==undefined),v=t[i],a=t[(i+1)%3],b=t[(i+2)%3],ma=m[i],mb=m[(i+2)%3];
      emit([v,ma,mb],[ma,a,b],[ma,b,mb]);
    }
    faces=next;
  }
  return {vertices,faces:faces.map(f=>f.t),faceUVs:faces.map(f=>f.uv)};
}

// Replace exterior mount geometry by named part provenance, never by bounds.
// Ball/cowl and the valve, pin, seals and internal bleed passages stay intact.
export function replaceMountPart(part){
  return part.ancestors.includes('Ribbed tapered root arm');
}

// Legacy spline overlays belonged to the WR-01 silhouette. The authored atlas
// already supplies edge wear/seams; those curves overshoot its rounded tip.
export const replaceWr02Part=part=>replaceMountPart(part)||['Leading-edge wear strip','Transverse panel joint'].includes(part.name);

export function fitWr02ToAuthored(wr02,compiled,reference){
  if(!reference.mountParts?.length||!reference.rootParts?.length||!reference.materials?.int)throw new Error('Authored mount/textures missing; regenerate eight-wing assets');
  const frame=authoredFrame(reference.bladeParts),bladeParts=frame.parts(reference.bladeParts),profile=authoredProfile(bladeParts),pin=rootMount.pinReach;
  const authoredMounts=frame.parts(reference.mountParts).filter(p=>p.role==='arm'),armProfile=authoredProfile(authoredMounts.filter(p=>p.positions.length>900),{findSlot:false});
  // The mount opens around the tested full section; never thin the wing.
  const rootDepthScale=()=>1;
  const bladeAttachX=profile.min+.01;
  const old=[.235,bladeStart,slot.start,slot.end,bladeEnd],target=[.235+pin,bladeAttachX,profile.slotStart,profile.slotEnd,profile.max];
  const forward=x=>x<=old[0]?x+pin:interpolate(x,old,target);
  const inverse=x=>interpolate(x,target,old);
  const middle=(profile.min+profile.max)/2,midChord=profile.section(middle).intervals[0];
  const sourceNeutralY=profile.height(middle,(midChord[0]+midChord[1])/2).mid,neutralY=0;
  const sectionBaseY=bx=>bladeOffset(clamp(inverse(bx),bladeStart,bladeEnd));
  const sourceY=profile.vertices.map(p=>p[1]),sourceHalf=(Math.max(...sourceY)-Math.min(...sourceY))/2;
  const rootChord=profile.section(bladeAttachX).intervals[0],oldRoot=bladeStation(bladeStart);
  const rootShift=(rootChord[0]+rootChord[1]-oldRoot.leading-oldRoot.fullTrailing)/2;
  const ease=x=>{const t=clamp((x-.235)/(bladeStart-.235),0,1);return t*t*(3-2*t);};
  function mapPoint(x,y,z){
    if(x<=.235)return [x,y,z];
    const bx=forward(x);
    if(x<bladeStart-1e-6)return [bx-pin,y,z+rootShift*ease(x)];
    const intervals=profile.section(bx).intervals,s=bladeStation(x),first=intervals[0],last=intervals.at(-1);
    let a=[s.leading,s.fullTrailing],b=[first[0],last[1]];
    if(intervals.length===2&&x>=slot.start&&x<slot.end){a=[s.leading,s.trailing,s.fullTrailing-slot.railChord,s.fullTrailing];b=[first[0],first[1],last[0],last[1]];}
    return [bx-pin,sectionBaseY(bx)+(y-bladeOffset(x)),interpolate(z,a,b)];
  }
  const sectionCamber=(bx,z)=>{
    const intervals=profile.section(Math.max(bx,bladeAttachX)).intervals,span=intervals.length===2&&z>intervals[0][1]?intervals[1]:intervals[0];
    const u=clamp((z-span[0])/Math.max(1e-8,span[1]-span[0]),0,1);
    return .008*(span[1]-span[0])*Math.sin(Math.PI*u);
  };
  const mount=prepareWr02Mount(compiled,authoredMounts,profile,inverse,sectionBaseY,sectionCamber,bladeHalf),mounts=mount.parts;
  const apertureHalf=mount.jointHalf;
  function rootY(part,y){
    // Keep WR-01's symmetric outer shell, increasing only its inner aperture.
    if(part.name.includes('clevis shroud cover')){
      const sign=Math.sign(y),base=.054,crown=.172;return sign*(apertureHalf+(Math.abs(y)-base)/(crown-base)*(crown-apertureHalf));
    }
    if(['Upper clevis cheek','Lower clevis cheek'].includes(part.name)){
      const object=compiled.source.group.getObjectByName(part.name),box=new THREE.Box3().setFromObject(object),upper=part.name.startsWith('Upper');
      return upper?apertureHalf+(y-box.min.y)/(box.max.y-box.min.y)*(box.max.y-apertureHalf):box.min.y+(y-box.min.y)/(box.max.y-box.min.y)*(-apertureHalf-box.min.y);
    }
    return y;
  }
  const movingJointBounds=new Map(['Upper eye plate','Lower eye plate','Root tongue'].map(name=>[name,new THREE.Box3().setFromObject(compiled.source.group.getObjectByName(name))]));
  function movingJointY(part,y){
    const box=movingJointBounds.get(part.name);if(!box)return y;
    const reinforcementHalf=apertureHalf-.0008;
    // Native valve-eye reinforcement stays inside the authored outer eye.
    // The authored thrust faces meet the fixed cheeks; inner bleed faces stay.
    if(part.name==='Upper eye plate')return box.min.y+(y-box.min.y)/(box.max.y-box.min.y)*(reinforcementHalf-box.min.y);
    if(part.name==='Lower eye plate')return -reinforcementHalf+(y-box.min.y)/(box.max.y-box.min.y)*(box.max.y+reinforcementHalf);
    return -reinforcementHalf+(y-box.min.y)/(box.max.y-box.min.y)*(2*reinforcementHalf);
  }
  const railCore=authoredRailCore(profile,neutralY,sectionCamber,pin);
  const retainedParts=[],replacedParts=[];
  for(let bi=0;bi<compiled.batches.length;bi++){
    const batch=compiled.batches[bi],mesh=wr02.children[bi];
    if(batch.material.map)continue;
    const original=batch.geometry,p=original.attributes.position,n=original.attributes.normal,t=original.attributes.uv;
    const positions=[],normals=[],uv=[],indices=[],locked=[];
    for(const part of batch.parts){
      if(replaceWr02Part(part)){replacedParts.push(part.name);continue;}
      const offset=positions.length/3;
      if(part.name==='Outer trailing-edge rail'){
        const core=railCore.geometry,p=core.attributes.position,n=core.attributes.normal,t=core.attributes.uv;
        retainedParts.push({...part,batch:bi,newVertexStart:offset,newIndexStart:indices.length,
          sourceVertexCount:part.vertexCount,sourceIndexCount:part.indexCount,vertexCount:p.count,indexCount:core.index.count,remeshed:true});
        positions.push(...p.array);normals.push(...n.array);uv.push(...t.array);
        for(const i of core.index.array)indices.push(i+offset);
        continue;
      }
      retainedParts.push({...part,batch:bi,newVertexStart:offset,newIndexStart:indices.length});
      for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i++){
        const xyz=[p.getX(i),p.getY(i),p.getZ(i)],index=positions.length/3;
        const moved=batch.moving?mapPoint(...xyz):[xyz[0],rootY(part,xyz[1]),xyz[2]];
        if(batch.moving)moved[1]=movingJointY(part,moved[1]);
        if(part.name==='Root tongue'){
          const [lo,hi]=mount.envelopeAt(moved[0]+pin,moved[2]);moved[1]=clamp(moved[1],lo+.0008,hi-.0008);
        }
        // Preserve WR-01's tested camber law, scaled with the new chord. The
        // source spar and galleries already include old camber, so replace only
        // that offset, rather than flattening or adding it twice.
        if(part.ancestors.includes('Internal carbon spar')||part.name==='Vent feed gallery'){
          const s=bladeStation(xyz[0]),u=clamp((xyz[2]-s.leading)/(s.trailing-s.leading),0,1);
          const oldCamber=.008*(s.trailing-s.leading)*Math.sin(Math.PI*u);
          moved[1]+=(sectionCamber(moved[0]+pin,moved[2])-oldCamber)*rootDepthScale(moved[0]+pin);
        }
        if(part.ancestors.includes('Internal carbon spar')){
          if(xyz[0]<=bladeStart+1e-5)moved[0]=mount.aperture.entry-pin;
          const bx=Math.max(moved[0]+pin,bladeAttachX),span=profile.section(bx).intervals[0],u=clamp((moved[2]-span[0])/(span[1]-span[0]),0,1);
          const half=Math.max(.0005,bladeHalf(clamp(inverse(bx),bladeStart,bladeEnd),u)),h=profile.height(bx,moved[2]),scale=rootDepthScale(bx),camber=sectionCamber(bx,moved[2]);
          const low=sectionBaseY(bx)+(camber+(h.mid-h.half-sourceNeutralY)/sourceHalf*half)*scale,high=sectionBaseY(bx)+(camber+(h.mid+h.half-sourceNeutralY)/sourceHalf*half)*scale;
          const gap=Math.min(.0008+.0032*(2-2*rootDepthScale(bx)),Math.max(0,(high-low)*.3));
          moved[1]=clamp(moved[1],low+gap,high-gap);
        }
        positions.push(...moved);normals.push(n.getX(i),n.getY(i),n.getZ(i));uv.push(t.getX(i),t.getY(i));
        if(moved.every((v,j)=>v===xyz[j]))locked.push(index);
      }
      for(let i=part.indexStart;i<part.indexStart+part.indexCount;i++)indices.push(original.index.getX(i)-part.vertexStart+offset);
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    for(const i of locked)g.attributes.normal.setXYZ(i,...normals.slice(i*3,i*3+3));
    for(const part of retainedParts)if(part.batch===bi&&part.name==='Root tongue')smoothMountNormals(g,part);
    g.computeBoundingBox();g.computeBoundingSphere();mesh.geometry.dispose();mesh.geometry=g;
  }
  railCore.geometry.dispose();
  const skin=wr02.children.find(m=>m.material.map),{vertices,faces,faceUVs}=refine(profile),positions=[],uv=[];
  for(const [bx,y,z] of vertices){
    const x=clamp(inverse(bx),bladeStart,bladeEnd),s=profile.section(bx).intervals,main=s[0],rail=s.length===2&&z>main[1]+1e-6;
    const span=rail?s.at(-1):main,u=clamp((z-span[0])/Math.max(1e-8,span[1]-span[0]),0,1);
    const side=clamp((y-sourceNeutralY)/sourceHalf,-1,1);
    const half=rail?slot.railDepth/2:Math.max(.0005,bladeHalf(x,u));
    // Retain the tested aerodynamic camber and section thickness around a
    // level reference plane, independent of the purchased blade's rigid pitch.
    positions.push(bx-pin,sectionBaseY(bx)+sectionCamber(bx,z)+side*half,z);uv.push((bx-pin)*2.8,z*2.8);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(faces.flat());g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
  skin.geometry.dispose();skin.geometry=skinWithAuthoredUVs(g,faces,faceUVs);g.dispose();skin.material=reference.materials[reference.bladeParts[0].material].clone();
  const insertion=extendBladeRoot(skin.geometry,bladeAttachX-pin,mount.aperture.entry-pin);skin.geometry.dispose();skin.geometry=insertion.geometry;
  const bedding={rootProfile:insertionProfile(skin.geometry,pin,mount.aperture.entry,mount.profile.max-1e-5)};
  const mountBox=new THREE.Box3();
  for(const part of mounts){
    const geometry=new THREE.BufferGeometry(),p=part.positions.map((v,i)=>i%3===0?v-pin:v);
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(part.normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(part.uv,2));geometry.setIndex(part.indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
    if(part.mountBody)smoothMountNormals(geometry);
    geometry.setAttribute('uv1',geometry.attributes.uv);
    const mesh=new THREE.Mesh(geometry,reference.materials[part.material].clone());mesh.position.x=pin;mesh.castShadow=mesh.receiveShadow=true;mesh.name=`WR-02 authored ${part.name}`;mesh.userData.mountRole=part.role;mesh.userData.mountBody=part.mountBody===true;mesh.userData.mountAddition=part.mountAddition||null;wr02.add(mesh);
    mountBox.union(geometry.boundingBox);
  }
  textureWr02Root(wr02,compiled,reference,frame,retainedParts,pin);
  const mountWidthM=mountBox.max.z-mountBox.min.z;
  const dimensions={ballToTipM:profile.max,carbonLengthM:profile.max-mount.aperture.entry,bladeWidthM:reference.metadata.bladeWidthM,
    neutralY,sectionBaseY,sectionCamber,rootDepthScale,armProfile,mountAperture:mount.aperture,jointHalfThickness:apertureHalf,authoredMount:mount,insertion,bedding,railStations:railCore.stations,retainedParts,replacedParts,mountWidthM,mountBounds:mountBox,slotStart:profile.slotStart,slotEnd:profile.slotEnd,skinVertices:vertices.length};
  wr02.userData.dimensions=dimensions;return dimensions;
}
