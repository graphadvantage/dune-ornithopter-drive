import * as THREE from '../wing-root/vendor/three.module.js';
import {compileWing,createEightWings} from '../eight-wing/assembly.js';
import {fitWr02ToAuthored} from '../eight-wing/wr02.js';
import {compileWr02Prototype} from '../eight-wing/wr02-aircraft.js';
import {sceneCalibration} from '../eight-wing/scene-scale.js';
import {catalogGeometry} from '../undercarriage/mesh-components.js';
import {withRearSparUnits} from '../undercarriage/rear-spar-units.js';
import {withRearLegSplay} from '../undercarriage/rear-leg-splay.js';
import {withFrontSlidingBars} from '../undercarriage/front-sliding-bars.js';
import {withFrontDiagonalActuators} from '../undercarriage/front-diagonal-actuators.js';
import {withFrontAftBraces} from '../undercarriage/front-aft-braces.js';
import {withFrontBracketLift} from '../undercarriage/front-bracket-lift.js';
import {withFrontStrutSlides} from '../undercarriage/front-strut-slides.js';
import {withZeroReference,createPoseRig,zeroPose} from '../undercarriage/pose.js';
import {splitRampHull,flangeReferenceDegrees} from '../undercarriage/ramp-hull.js';
import {narrowKickPlate} from '../undercarriage/kick-plate.js';
import {createLandingGearMotion} from '../undercarriage/landing-gear.js';
import {createRampMotion} from '../undercarriage/ramp.js';
import {createCargoDropMotion} from '../undercarriage/cargo-drop.js';

export function geometry(part,indices=part.indices){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));
  g.setAttribute('normal',new THREE.Float32BufferAttribute(part.normals,3));
  if(part.uv){g.setAttribute('uv',new THREE.Float32BufferAttribute(part.uv,2));g.setAttribute('uv1',g.attributes.uv);}
  g.setIndex(indices);return g;
}
export function buildReport(catalog,data,baseline){
  const extended=[withRearSparUnits,withRearLegSplay,withFrontSlidingBars,withFrontDiagonalActuators,withFrontAftBraces,withFrontBracketLift].reduce((report,wrap)=>wrap(report),catalog);
  return withFrontStrutSlides(withZeroReference(extended,baseline,'ramp-down-base-3'),data);
}
// Identical rig construction and mesh partitions to /undercarriage; only the
// presentation material changes from catalog colors to the purchased PBR skin.
export function createUndercarriage(data,report,materials){
  const rig=createPoseRig(report),body=new THREE.Group(),group=new THREE.Group();group.add(body,rig.group);
  for(const part of data.parts){
    const specs=report.components.filter(c=>c.object===part.name);
    if(!specs.length||part.name==='Fuz'&&part.material!=='fuz'){body.add(new THREE.Mesh(geometry(part),materials[part.material]));continue;}
    const {entries,remaining}=catalogGeometry(part,specs);
    for(const {spec,indices} of entries){
      let renderPart=part,renderIndices=indices;
      if(part.name==='apparel'&&spec.component===0){
        const split=splitRampHull(part,spec.triangleIndices);renderPart=split.ramp;renderIndices=split.ramp.indices;
        const material=materials[part.material].clone();material.side=THREE.FrontSide;material.polygonOffset=true;material.polygonOffsetFactor=-1;material.polygonOffsetUnits=-2;
        material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <logdepthbuf_fragment>',`#include <logdepthbuf_fragment>
#if defined(USE_LOGDEPTHBUF) && defined(USE_LOGDEPTHBUF_EXT)
gl_FragDepthEXT = max(0.0, gl_FragDepthEXT - 0.000002);
#endif`);};material.customProgramCacheKey=()=>'ramp-flange-depth-v2';
        const flange=new THREE.Mesh(geometry(split.flanges),material),hinge=report.joints.find(j=>j.id==='H-01'),at=new THREE.Vector3(...hinge.centerLocal);
        flange.quaternion.setFromAxisAngle(new THREE.Vector3(...hinge.manualControl.axis).normalize(),THREE.MathUtils.degToRad(flangeReferenceDegrees));
        flange.position.copy(at).sub(at.clone().applyQuaternion(flange.quaternion));body.add(flange);
      }
      if(part.name==='apparel'&&spec.component===41)renderPart=narrowKickPlate(part,indices,report.joints.find(j=>j.id==='H-02').centerLocal).part;
      const mesh=new THREE.Mesh(geometry(renderPart,renderIndices),materials[part.material]);
      mesh.name=`${part.name}/${spec.component}`;mesh.userData.component=spec;rig.attach(mesh,spec);
    }
    if(remaining.length)body.add(new THREE.Mesh(geometry(part,remaining),materials[part.material]));
  }
  rig.apply(zeroPose(report));return {group,body,rig};
}
// Extract the existing WR-02 vent triangles into their original rigid nozzle
// frames. Geometry/UVs stay unchanged; only their rotation is animated.
function subset(g,selected){
  const out=new THREE.BufferGeometry(),unique=[...new Set(selected)],remap=new Map(unique.map((id,i)=>[id,i]));
  for(const [name,a] of Object.entries(g.attributes)){const values=[];for(const id of unique)for(let j=0;j<a.itemSize;j++)values.push(a.array[id*a.itemSize+j]);out.setAttribute(name,new THREE.Float32BufferAttribute(values,a.itemSize));}
  out.setIndex(selected.map(id=>remap.get(id)));out.computeBoundingBox();out.computeBoundingSphere();
  let start=0,last=-1;
  for(let i=0;i<selected.length;i+=3){const source=selected.sourceOffsets[i/3],material=g.groups.find(group=>source>=group.start&&source<group.start+group.count)?.materialIndex??0;
    if(material!==last){if(i>start)out.addGroup(start,i-start,last);start=i;last=material;}}
  if(selected.length>start)out.addGroup(start,selected.length-start,last);return out;
}
function selectIndices(g,keep){
  const result=[];result.sourceOffsets=[];
  for(let i=0;i<(g.index?.count??g.attributes.position.count);i+=3)if(keep(i)){
    for(let j=0;j<3;j++)result.push(g.index?g.index.getX(i+j):i+j);result.sourceOffsets.push(i);
  }return result;
}
export function createWr02(metadata,reference){
  const original=compileWing(),prototype=new THREE.Group();
  for(const batch of original.batches){const mesh=new THREE.Mesh(batch.geometry.clone(),Array.isArray(batch.material)?batch.material.map(m=>m.clone()):batch.material.clone());prototype.add(mesh);}
  const dimensions=fitWr02ToAuthored(prototype,original,reference),compiled=compileWr02Prototype(original,prototype),vents=new Map();
  for(let bi=0;bi<original.batches.length;bi++){
    const parts=dimensions.retainedParts.filter(part=>part.batch===bi),g=compiled.batches[bi].geometry;
    const nozzle=part=>part.ancestors.find(name=>/^(Inner|Outer) pivoting vent$/.test(name));
    const moving=parts.filter(nozzle);if(!moving.length)continue;
    for(const name of new Set(moving.map(nozzle))){
      const ranges=moving.filter(part=>nozzle(part)===name),indices=selectIndices(g,i=>ranges.some(p=>i>=p.newIndexStart&&i<p.newIndexStart+p.indexCount));
      if(!vents.has(name))vents.set(name,{name,parts:[],center:null});
      const vent=vents.get(name),tube=ranges.find(p=>p.name.endsWith('vent tube'));
      if(tube){const tubeIndices=selectIndices(g,i=>i>=tube.newIndexStart&&i<tube.newIndexStart+tube.indexCount),box=new THREE.Box3();
        for(const id of tubeIndices)box.expandByPoint(new THREE.Vector3().fromBufferAttribute(g.attributes.position,id));
        vent.bounds=box;vent.center=box.getCenter(new THREE.Vector3());vent.center.x=box.min.x;
      }
      vent.parts.push({geometry:subset(g,indices),material:compiled.batches[bi].material});
    }
    compiled.batches[bi]={...compiled.batches[bi],geometry:subset(g,selectIndices(g,i=>!moving.some(p=>i>=p.newIndexStart&&i<p.newIndexStart+p.indexCount)))};
  }
  const assembly=createEightWings(metadata,compiled);
  for(const wing of assembly.wings){
    wing.vents=[...vents.values()].map(vent=>{
      const pivot=new THREE.Group();pivot.position.copy(vent.center);pivot.userData.nozzleBounds=vent.bounds;wing.fold.add(pivot);
      for(const part of vent.parts){const mesh=new THREE.Mesh(part.geometry,part.material);mesh.position.copy(vent.center).negate();pivot.add(mesh);}return pivot;
    });
  }
  return {assembly,dimensions,original,prototype};
}
export function createAircraft(data,reference,catalog,baseline,flight,cargo){
  const report=buildReport(catalog,data,baseline),gear=createUndercarriage(data,report,reference.materials),wing=createWr02(data.metadata,reference);
  const calibration=sceneCalibration(data.metadata.airframeLength),group=new THREE.Group();group.name='Full simulation / WR-02';group.scale.setScalar(calibration.metresPerUnit);group.add(gear.group,wing.assembly.group);group.updateMatrixWorld(true);gear.rig.apply(gear.rig.values);
  const gearMotion=createLandingGearMotion(report,flight),rampMotion=createRampMotion(report),cargoMotion=createCargoDropMotion(report,flight,cargo,gearMotion);
  return {group,report,gear,wing,calibration,gearMotion,rampMotion,cargoMotion};
}
