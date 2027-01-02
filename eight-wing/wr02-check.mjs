import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from '../wing-root/vendor/three.module.js';
import { rootMount } from '../wing-root/structure.js';
import { sceneCalibration } from './scene-scale.js';
import { authoredFrame } from './authored-frame.js';
import { authoredProfile } from './authored-profile.js';
import { replaceWr02Part } from './wr02.js';
globalThis.document={createElement:()=>({getContext:()=>({measureText:t=>({width:t.length*18}),fillText(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
const {compileWing}=await import('./assembly.js');
const {createComparison}=await import('./comparison.js');
const reference=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/authored-wing.json',import.meta.url)));
const metadata=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/manifest.json',import.meta.url)));
const compiled=compileWing(),calibration=sceneCalibration(metadata.airframeLength);
reference.materials={int:new THREE.MeshStandardMaterial({map:new THREE.Texture(),normalMap:new THREE.Texture(),roughnessMap:new THREE.Texture(),metalnessMap:new THREE.Texture()})};
const comparison=createComparison({...reference,group:new THREE.Group()},compiled,new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial()),-1,calibration);
const dimensions=comparison.wr02Dimensions;
let unchangedBallCowlVertices=0,retainedVertices=0;
for(let bi=0;bi<compiled.batches.length;bi++){
  const batch=compiled.batches[bi],original=batch.geometry,wr01=comparison.approved.children[bi].geometry,wr02=comparison.wr02.children[bi].geometry;
  for(const name of ['position','normal','uv'])assert.deepEqual(wr01.attributes[name].array,original.attributes[name].array,'WR-01 unchanged');
  assert.ok(wr02.attributes.position.array.every(Number.isFinite));assert.ok(wr02.attributes.normal.array.every(Number.isFinite));
  if(batch.material.map)continue;
  const expected=batch.parts.filter(p=>!replaceWr02Part(p)),actual=dimensions.retainedParts.filter(p=>p.batch===bi);
  assert.deepEqual(actual.map(p=>p.name),expected.map(p=>p.name),'Every non-replaced part retained');
  const reprojected=comparison.wr02.children[bi].userData.authoredRootTexture;
  for(let i=0;i<actual.length;i++)if(actual[i].name!=='Outer trailing-edge rail'){
    assert.equal(actual[i].vertexCount,expected[i].vertexCount,'Other component vertices unchanged');
    assert.equal(actual[i].indexCount,expected[i].indexCount,'Other component topology unchanged');
  }
  const indexCount=actual.reduce((sum,p)=>sum+p.indexCount,0);
  assert.equal(wr02.attributes.position.count,reprojected?indexCount:actual.reduce((sum,p)=>sum+p.vertexCount,0));
  assert.equal(wr02.index?.count||wr02.attributes.position.count,indexCount);
  for(const part of actual){
    retainedVertices+=part.vertexCount;
    if(!part.ancestors.some(n=>['Drive ball','Flared root cowl'].includes(n)))continue;
    unchangedBallCowlVertices+=part.vertexCount;
    // Reprojection splits texture seams but preserves each original triangle's
    // positions and normals exactly; changing UVs is explicitly requested.
    for(const name of ['position','normal'])for(let i=0;i<part.indexCount;i++){
      const a=original.attributes[name],b=wr02.attributes[name],oldIndex=original.index.getX(part.indexStart+i),newIndex=reprojected?part.newIndexStart+i:wr02.index.getX(part.newIndexStart+i);
      for(let k=0;k<a.itemSize;k++)assert.equal(b.array[newIndex*a.itemSize+k],a.array[oldIndex*a.itemSize+k],'Ball/cowl triangles unchanged exactly');
    }
  }
}
assert.equal(unchangedBallCowlVertices,compiled.batches.flatMap(b=>b.parts).filter(p=>p.ancestors.some(n=>['Drive ball','Flared root cowl'].includes(n))).reduce((sum,p)=>sum+p.vertexCount,0));
assert.ok(unchangedBallCowlVertices>0);
for(const name of ['Upper spar cap','Lower spar cap','Bleed duct, arm and spar','Vent feed gallery','Inner vent tube','Outer vent tube','Bleed valve eye wall','Hinge pin'])assert.ok(dimensions.retainedParts.some(p=>p.name===name),`Retain ${name}`);
const frame=authoredFrame(reference.bladeParts),authored=authoredProfile(frame.parts(reference.bladeParts));
const carbon=comparison.wr02.children[compiled.batches.findIndex(b=>b.material.map)].geometry,p=carbon.attributes.position;
const actual=authoredProfile([{positions:Array.from(p.array).map((v,i)=>i%3===0?v+rootMount.pinReach:v),indices:Array.from(carbon.index.array)}],{findSlot:false});
for(const x of [2,2.5,3,4,8,11.9,12,14,16,17.7,17.84,17.87]){
  const a=authored.section(x).intervals,b=actual.section(x).intervals;
  assert.equal(b.length,a.length,`Cutout at ${x}`);
  for(let j=0;j<a.length;j++)for(let k=0;k<2;k++)assert.ok(Math.abs(a[j][k]-b[j][k])<2e-5,`Leveled authored edge at ${x}`);
  for(const u of [.2,.5,.8]){
    const [lo,hi]=b[0],z=lo+(hi-lo)*u;
    assert.ok(Math.abs(actual.height(x,z).mid-dimensions.sectionBaseY(x)-dimensions.sectionCamber(x,z))<.001,`Preserve scaled WR-01 camber at ${x}, ${u}`);
  }
}
// The visible perimeter follows the authored kink, width and slot closure;
// the retained support stays inset at every original break and between breaks.
for(const x of [11.95,12.1,13,14.1,15.1,15.5,16,16.5,17,17.5,17.75,17.82,17.84]){
  const a=authored.section(x).intervals.at(-1),b=actual.section(x).intervals.at(-1);
  assert.ok(Math.abs((b[1]-b[0])-(a[1]-a[0]))<2e-6,'Authored perimeter rail width');
  for(const u of [.1,.5,.9]){
    const z=b[0]+(b[1]-b[0])*u;
    assert.ok(Math.abs(actual.height(x,z).mid-dimensions.neutralY-dimensions.sectionCamber(x,z))<.0005,'Rail stays on its authored straight run');
  }
}
const railPart=dimensions.retainedParts.find(p=>p.name==='Outer trailing-edge rail');
assert.ok(railPart.remeshed,'Legacy rail rebuilt from authored breakpoints');
const railBatch=comparison.wr02.children[railPart.batch].geometry,railP=railBatch.attributes.position;
const support=authoredProfile([{positions:Array.from(railP.array.slice(railPart.newVertexStart*3,(railPart.newVertexStart+railPart.vertexCount)*3)).map((v,i)=>i%3===0?v+rootMount.pinReach:v),
 indices:Array.from(railBatch.index.array.slice(railPart.newIndexStart,railPart.newIndexStart+railPart.indexCount)).map(i=>i-railPart.newVertexStart)}],{findSlot:false});
for(let i=1;i<dimensions.railStations.length;i++){
  const x=(dimensions.railStations[i-1].x+dimensions.railStations[i].x)/2,a=authored.section(x).intervals.at(-1),s=support.section(x).intervals[0];
  assert.ok(s[0]>a[0]+(a[1]-a[0])*.2&&s[1]<a[1]-(a[1]-a[0])*.2,'Support cannot form a competing rail outline');
}
const edges=new Map();for(const t of actual.indices)for(let i=0;i<3;i++){
  const a=t[i],b=t[(i+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`;edges.set(key,(edges.get(key)||0)+1);
}
assert.ok([...edges.values()].every(n=>n===2),'Closed skin');
assert.equal(actual.vertices.length-edges.size+actual.indices.length,0,'One authored through-slot');
const copies=comparison.wr02.children.slice(compiled.batches.length);
assert.ok(copies.length>0&&copies.every(m=>m.userData.mountRole==='arm'),'Native WR-01 housing replaces imported housing');
const aperture=dimensions.mountAperture;
const mountBody=copies.find(m=>m.userData.mountBody);assert.ok(mountBody,'Dimensionally corrected authored arm retained');
const bp=mountBody.geometry.attributes.position,ix=mountBody.geometry.index;
assert.equal(copies.filter(m=>m.userData.mountBody).length,1,'One continuous authored mount body');
assert.ok(!copies.some(m=>m.userData.mountAddition),'No separate cheek or back-plate overlays');
let bandFaces=0;
for(let i=0;i<ix.count;i+=3){
  const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],x=ids.reduce((s,k)=>s+bp.getX(k)+rootMount.pinReach,0)/3,y=ids.reduce((s,k)=>s+bp.getY(k),0)/3;
  if(x>aperture.entry&&y>aperture.low&&y<aperture.high)bandFaces++;
}
assert.ok(bandFaces>0,'Continuous side surface spans the former cheek gap');

const bodyProfile=authoredProfile([{positions:Array.from(bp.array).map((v,i)=>i%3===0?v+rootMount.pinReach:v),indices:Array.from(ix.array)}],{findSlot:false});
// Restore the complete authored moving mount, including the rounded eye and
// raised transition; no clipped WR-01-style tongue/shoulder substitutes.
const authoredArms=frame.parts(reference.mountParts).filter(p=>p.role==='arm');
const originalCopies=copies.filter(m=>!m.userData.mountAddition);
assert.equal(originalCopies.length,authoredArms.length,'All authored mount details retained');
assert.ok(mountBody.geometry.boundingBox.min.x+rootMount.pinReach<.65,'Full authored rounded eye restored');
assert.ok(!dimensions.retainedParts.some(p=>p.name==='Root transition shoulder'),'No WR-01 shoulder overlay');
for(let i=0;i<originalCopies.length;i++)if(!originalCopies[i].userData.mountBody){
  const a=authoredArms[i],b=originalCopies[i].geometry.attributes.position;
  assert.equal(b.count,a.positions.length/3);
  for(let j=0;j<b.count;j++)assert.ok(Math.abs(b.getX(j)+rootMount.pinReach-a.positions[j*3])<2e-6&&Math.abs(b.getZ(j)-dimensions.authoredMount.widenZ(a.positions[j*3],a.positions[j*3+2]))<2e-6,'Authored detail X/Z geometry preserved');
  assert.deepEqual(Array.from(originalCopies[i].geometry.attributes.uv.array),Array.from(new Float32Array(a.uv)),'Authored detail UVs retained');
}
const originalMountBody=authoredArms.find(p=>p.positions.length>900);
for(let i=0;i<originalMountBody.positions.length;i+=3){
  const [x,y,z]=originalMountBody.positions.slice(i,i+3);
  if(x<=dimensions.authoredMount.jointEnd+.15||!(y>aperture.sourceHigh+.006||y<aperture.sourceLow-.006))continue;
  const target=[x,dimensions.authoredMount.dilate(y),dimensions.authoredMount.widenZ(x,z)];let found=false;
  for(let j=0;j<bp.count&&!found;j++)found=Math.abs(bp.getX(j)+rootMount.pinReach-target[0])<2e-6&&Math.abs(bp.getY(j)-target[1])<2e-6&&Math.abs(bp.getZ(j)-target[2])<2e-6;
  assert.ok(found,'Authored raised-contour landmarks retained after side widening');
}
for(const x of [1.9,2.1,2.3]){
  const span=dimensions.armProfile.section(x).intervals[0];
  for(const u of [.25,.5,.75]){
    const z=span[0]+(span[1]-span[0])*u,source=dimensions.armProfile.height(x,z),target=bodyProfile.height(x,dimensions.authoredMount.widenZ(x,z));
    assert.ok(Math.abs(target.mid+target.half-dimensions.authoredMount.dilate(source.mid+source.half))<.0005,`Authored top stand-off at ${x}/${u}: delta=${target.mid+target.half-dimensions.authoredMount.dilate(source.mid+source.half)}`);
    assert.ok(Math.abs(target.mid-target.half-dimensions.authoredMount.dilate(source.mid-source.half))<.0005,`Authored lower contour at ${x}/${u}: delta=${target.mid-target.half-dimensions.authoredMount.dilate(source.mid-source.half)}`);
  }
}
// Flat inserted root reaches the pocket back stop, without moving the tip or
// changing any outboard aerodynamic section. The mount is a continuous
// authored shell, with the blade intersecting its solid seat.
assert.ok(Math.abs(actual.min-aperture.entry)<2e-6,'Blade reaches insertion stop');
assert.ok(Math.abs(actual.max-authored.max)<2e-6,'Wing tip unchanged');
const root=dimensions.bedding.rootProfile,cut=dimensions.insertion.cutX+rootMount.pinReach;
for(const u of [.2,.5,.8]){
  const a=root.section(aperture.entry+.001).intervals[0],b=root.section(cut-.001).intervals[0];
  assert.ok(Math.abs(a[0]-b[0])<2e-6&&Math.abs(a[1]-b[1])<2e-6,'Insertion tab keeps full root chord');
  const h=root.height(aperture.entry+.001,a[0]+(a[1]-a[0])*u),q=root.height(cut-.001,b[0]+(b[1]-b[0])*u);
  assert.ok(Math.abs(h.mid-q.mid)<2e-6&&Math.abs(h.half-q.half)<2e-6,'No thickness taper in insertion tab');
}
assert.ok(Math.abs(dimensions.authoredMount.sideWidth-.025)<1e-9,'Additional spar-side width');
for(let i=0;i<ix.count;i+=3){
  const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)],x=ids.reduce((s,k)=>s+bp.getX(k)+rootMount.pinReach,0)/3,z=ids.reduce((s,k)=>s+bp.getZ(k),0)/3;
  assert.ok(Math.hypot(x-rootMount.pinReach,z)>.058,'Existing pin/valve bore is clear');
}
assert.ok(aperture.high-aperture.low>=aperture.wingHigh-aperture.wingLow+.0029,'Opening clears full unthinned wing');
assert.ok(aperture.outerLow<=aperture.low-aperture.wall+1e-7&&aperture.outerHigh>=aperture.high+aperture.wall-1e-7,'Thicker mount retains wall thickness');
for(const x of [2,2.2,3,8,16])assert.equal(dimensions.rootDepthScale(x),1,'No extra Y taper or root thinning');
function partY(part){const mesh=comparison.wr02.children[part.batch],g=mesh.geometry,a=g.attributes.position,values=[];for(let i=0;i<part.indexCount;i++){const k=g.index?g.index.getX(part.newIndexStart+i):part.newIndexStart+i;values.push(a.getY(k));}return [Math.min(...values),Math.max(...values)];}
for(const name of ['Clevis trunnion','Trunnion retaining ring','Upper pin cap','Lower pin cap']){
  const part=dimensions.retainedParts.find(p=>p.name===name);assert.ok(part,`Native ${name} retained`);
  const box=new THREE.Box3().setFromObject(compiled.source.group.getObjectByName(name)),[lo,hi]=partY(part);
  assert.ok(Math.abs(lo-box.min.y)<1e-7&&Math.abs(hi-box.max.y)<1e-7,`WR-01 vertical dimensions: ${name}`);
}
// Moving eye/neck must fill the fixed cheek spacing, not float inside it.
const joint=dimensions.jointHalfThickness,upperEye=partY(dimensions.retainedParts.find(p=>p.name==='Upper eye plate')),lowerEye=partY(dimensions.retainedParts.find(p=>p.name==='Lower eye plate'));
const upperCheek=partY(dimensions.retainedParts.find(p=>p.name==='Upper clevis cheek')),lowerCheek=partY(dimensions.retainedParts.find(p=>p.name==='Lower clevis cheek')),tongue=partY(dimensions.retainedParts.find(p=>p.name==='Root tongue'));
const hingeSection=bodyProfile.section(rootMount.pinReach),hingeYs=hingeSection.segments.flat().map(p=>p[0]);
assert.ok(Math.abs(Math.max(...hingeYs)-upperCheek[0])<1e-7&&Math.abs(Math.min(...hingeYs)-lowerCheek[1])<1e-7,'Authored eye meets fixed cheeks with no Y gap');
assert.ok(upperEye[1]<=joint-.0007&&lowerEye[0]>=-joint+.0007,'Native reinforcement stays beneath authored exterior');
assert.ok(Math.abs(upperEye[0]-.028)<1e-7&&Math.abs(lowerEye[1]+.028)<1e-7,'Internal bleed-valve channel unchanged');
for(const name of ['Upper eye plate','Lower eye plate']){
  const part=dimensions.retainedParts.find(p=>p.name===name),before=compiled.batches[part.batch].geometry,after=comparison.wr02.children[part.batch].geometry;
  for(let i=0;i<part.indexCount;i++){
    const a=before.index.getX(part.indexStart+i),b=after.index?after.index.getX(part.newIndexStart+i):part.newIndexStart+i;
    for(const axis of ['getX','getZ'])assert.equal(after.attributes.position[axis](b),before.attributes.position[axis](a),'Pivot and in-plane eye geometry unchanged');
  }
}
for(const name of ['Upper clevis shroud cover','Lower clevis shroud cover']){
  const [lo,hi]=partY(dimensions.retainedParts.find(p=>p.name===name));
  assert.ok(Math.abs((name.startsWith('Upper')?hi:-lo)-.172)<1e-7,'Symmetric WR-01 housing outer envelope');
}
const upperHousing=partY(dimensions.retainedParts.find(p=>p.name==='Upper clevis shroud cover')),lowerHousing=partY(dimensions.retainedParts.find(p=>p.name==='Lower clevis shroud cover'));
assert.ok(Math.abs(upperHousing[1]+lowerHousing[0])<1e-8,'Housing centered vertically in cowl');
assert.ok(upperHousing[0]>=aperture.high&&lowerHousing[1]<=aperture.low,'Housing aperture accepts full wing thickness');
// The carbon and mount use the purchased PBR maps and atlas coordinates.
for(const mesh of [comparison.wr02.children[compiled.batches.findIndex(b=>b.material.map)],...copies])for(const map of ['map','normalMap','roughnessMap','metalnessMap'])assert.equal(mesh.material[map],reference.materials.int[map]);
const weave=compiled.batches.find(b=>b.material.map).material.map;
comparison.wr02.traverse(mesh=>{if(!mesh.isMesh)return;for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){assert.notEqual(m.map,weave,'Remove procedural weave');assert.notEqual(m.bumpMap,weave,'Remove procedural weave bump');}});
// Regression: spar caps and the skin must follow the same scaled camber.
for(const part of dimensions.retainedParts.filter(p=>p.ancestors.includes('Internal carbon spar'))){
  const q=comparison.wr02.children[part.batch].geometry.attributes.position;
  for(let j=0;j<part.vertexCount;j+=37){
    const i=part.newVertexStart+j,x=q.getX(i)+rootMount.pinReach,z=q.getZ(i);let surface=actual.height(x,z);const y=q.getY(i);
    // Buried root reinforcement may sit outside the thinned skin but must stay
    // under the metal mount. Outboard, only the aerodynamic skin encloses it.
    if(x<dimensions.armProfile.max){const intervals=dimensions.armProfile.section(x).intervals;if(intervals.some(([a,b])=>z>a&&z<b)){
      const mount=dimensions.armProfile.height(x,z),low=Math.min(surface.mid-surface.half,dimensions.mountAperture.outerLow),high=Math.max(surface.mid+surface.half,dimensions.mountAperture.outerHigh);surface={mid:(low+high)/2,half:(high-low)/2};
    }}
    assert.ok(y<surface.mid+surface.half+.0005&&y>surface.mid-surface.half-.0005,`Internal spar contained at ${x},${z}: y=${y}, envelope=${JSON.stringify(surface)}`);
  }
}
assert.ok(carbon.attributes.uv.array.every(v=>Number.isFinite(v)&&v>=-1e-5&&v<=1.00001),'Authored UV atlas, not repeating procedural coordinates');
assert.ok(!dimensions.retainedParts.some(p=>['Leading-edge wear strip','Transverse panel joint'].includes(p.name)),'Remove orphan spline overlays');
for(const part of dimensions.retainedParts.filter(p=>/vent tube|Bleed duct|Vent feed gallery/i.test(p.name))){
  const mesh=comparison.wr02.children[part.batch],material=Array.isArray(mesh.material)?mesh.material[1]:mesh.material;
  assert.equal(material.color.getHex(),compiled.batches[part.batch].material.color.getHex(),'Preserve vent and piping colors');
}
// A constant-Y aperture, not a tapered wing, clears the complete overlap.
for(const x of [1.95,2,2.1,2.2]){
  const [a,b]=actual.section(x).intervals[0];
  for(const u of [.1,.2,.5,.8,.9]){const skin=actual.height(x,a+(b-a)*u);
    assert.ok(skin.mid+skin.half<aperture.high-.001,'Full wing below aperture ceiling');
    assert.ok(skin.mid-skin.half>aperture.low+.001,'Full wing above aperture floor');
  }
}
assert.ok(dimensions.mountBounds.max.z-dimensions.mountBounds.min.z>.34,'Mount widened independently of ball/cowl');
console.log(JSON.stringify({socketToTipM:calibration.length(dimensions.ballToTipM),carbonLengthM:calibration.length(dimensions.carbonLengthM),
  mountMaxWidthM:calibration.length(dimensions.mountBounds.max.z-dimensions.mountBounds.min.z),mountThicknessM:calibration.length(aperture.outerHigh-aperture.outerLow),mountApertureHeightM:calibration.length(aperture.high-aperture.low),
  neutralPlaneY:dimensions.neutralY,unchangedBallCowlVertices,retainedVertices,authoredMountComponents:copies.length,skinVertices:dimensions.skinVertices},null,2));

// Grounded southern copy uses the finished WR-02 buffers at the existing cups.
const {createWr02Aircraft}=await import('./wr02-aircraft.js');
const bodyData=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/airframe.json',import.meta.url))),body=new THREE.Group();
for(const part of bodyData.parts){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));g.setIndex(part.indices);body.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial()));}
const originalBodyBounds=new THREE.Box3().setFromObject(body),groundY=originalBodyBounds.min.y-.015/calibration.metresPerUnit;
const second=createWr02Aircraft(body,metadata,compiled,comparison,calibration,groundY);
assert.notEqual(second.body,body);assert.equal(second.body.children[0].geometry,body.children[0].geometry,'Airframe copy retains source geometry');
assert.equal(second.assembly.wings.length,8);assert.equal(second.compiled.batches.length,compiled.batches.length+1,'Authored arm shares moving frame; native housing retained');
assert.ok(Math.abs(new THREE.Box3().setFromObject(second.body).min.y-groundY)<1e-8,'Landing gear meets the ground plane');
assert.ok(Math.abs(calibration.length(second.bounds().min.z-new THREE.Box3().setFromObject(comparison.group).max.z)-4)<1e-6,'Park four metres south of the wing set');
assert.ok(new THREE.Box3().setFromObject(second.assembly.group).min.y>groundY,'WR-02 wings clear the ground');
for(const w of second.assembly.wings){
  const expected=new THREE.Vector3(...w.mount.position).add(second.group.position),centre=w.pin.localToWorld(new THREE.Vector3(-rootMount.pinReach,0,0));
  assert.ok(centre.distanceTo(expected)<1e-7,'Root ball stays concentric with its original cup');
  assert.equal(w.pin.children.length+w.fold.children.length-1,second.compiled.batches.length);
  for(let i=0;i<compiled.batches.length;i++)assert.equal(second.compiled.batches[i].geometry,comparison.wr02.children[i].geometry,'Reuse completed WR-02 geometry');
}
const prototypePosition=comparison.wr02.position.clone();second.assembly.setProgress(.4);second.assembly.setProgress(0);
assert.deepEqual(comparison.wr02.position.toArray(),prototypePosition.toArray(),'Articulation does not move the prototype');
assert.deepEqual(new THREE.Box3().setFromObject(body),originalBodyBounds,'Original aircraft geometry and pose unchanged');
console.log(JSON.stringify({wr02Aircraft:{wings:8,materialBatches:second.compiled.batches.length,southOffsetM:calibration.length(second.group.position.z),gapM:second.gapM,groundClearanceM:calibration.length(new THREE.Box3().setFromObject(second.assembly.group).min.y-groundY)}},null,2));
