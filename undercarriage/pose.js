import * as THREE from '../wing-root/vendor/three.module.js';
import {createFrontStrutSlideRig} from './front-strut-slides.js?v=internal-seat-slides-1';

export const storageKey='undercarriage.pose.v1';
const rounded=n=>Math.round(n*10000)/10000||0;
// Rotations are axial vectors: under reflection across X, their transformed
// axis is -M*a. The sign also depends on which orientation the catalog chose
// for the L axis; blindly negating every angle would reverse some pitch joints.
export function pairControls(report){
  const byId=new Map(report.joints.map(j=>[j.id,j]));
  return report.joints.filter(j=>!/-L\d+$/.test(j.id)).map(j=>{
    const mirrorId=j.id.replace('-R','-L'),mirror=mirrorId===j.id?null:byId.get(mirrorId);
    let factor=1;
    if(mirror){
      const a=j.manualControl.axis,b=mirror.manualControl.axis;
      const reflected=j.manualControl.kind==='prismatic'?[-a[0],a[1],a[2]]:[a[0],-a[1],-a[2]];
      factor=reflected.reduce((sum,x,i)=>sum+x*b[i],0)<0?-1:1;
    }
    return {id:j.id,joint:j,mirrorId:mirror?.id??null,factor,
      label:mirror?j.label.replace(/ R$/,'')+' · L/R':j.label};
  });
}
export function zeroPose(report){return Object.fromEntries(report.joints.map(j=>[j.id,0]));}
export function cleanPose(report,values){
  const result=zeroPose(report);
  for(const j of report.joints){
    const n=values?.[j.id];
    if(n!==undefined&&(!Number.isFinite(n)||typeof n!=='number'))throw new Error(`Invalid value for ${j.id}`);
    result[j.id]=rounded(Math.max(j.manualControl.min,Math.min(j.manualControl.max,n??0)));
  }
  for(const pair of pairControls(report))if(pair.mirrorId)result[pair.mirrorId]=rounded(result[pair.id]*pair.factor);
  return result;
}
// Keep the source mesh and axes intact; controls become deltas about this pose.
export function withZeroReference(report,saved,id){
  const values=readPose(report,JSON.stringify(saved));
  if(!values)throw new Error('Zero reference does not match the catalog.');
  const result=structuredClone(report);
  result.poseRig.zeroReference=id;
  for(const j of result.joints){
    const offset=values[j.id];j.manualControl.zeroOffset=offset;
    j.manualControl.min=rounded(j.manualControl.min-offset);
    j.manualControl.max=rounded(j.manualControl.max-offset);
  }
  return result;
}
export function readPose(report,text){
  try{
    const saved=JSON.parse(text);
    if(saved?.version!==1||saved.catalogVersion!==report.version||saved.sourceAsset!==report.preparedAssetSha256)return null;
    if(report.joints.some(j=>saved.joints?.[j.id]?.unit&&saved.joints[j.id].unit!==j.manualControl.unit))return null;
    if(saved.zeroReference&&saved.zeroReference!==report.poseRig.zeroReference)return null;
    const values=Object.fromEntries(report.joints.map(j=>[j.id,(saved.joints?.[j.id]?.value??0)-(saved.zeroReference?0:(j.manualControl.zeroOffset??0))]));
    if(!saved.pairedControls)for(const pair of pairControls(report))if(pair.mirrorId&&values[pair.id]===0&&values[pair.mirrorId]!==0)values[pair.id]=values[pair.mirrorId]/pair.factor;
    return cleanPose(report,values);
  }catch{return null;}
}
export function poseSnapshot(report,values){
  const cleaned=cleanPose(report,values);
  return {version:1,catalogVersion:report.version,sourceAsset:report.preparedAssetSha256,
    frame:report.poseRig.zeroReference?'joint-local deltas from approved zero pose':'joint-local deltas from authored ground rest',...(report.poseRig.zeroReference?{zeroReference:report.poseRig.zeroReference}:{}),translationUnits:'m',rotationUnits:'deg',
    pairedControls:true,frontSlidesCoupled:true,...(report.poseRig.frontUpperSeatsOnStrut?{frontUpperSeatsOnStrut:true}:{}),...(report.poseRig.frontBracketLift?{frontBracketLift:true}:{}),...(report.poseRig.frontAftBracesSkidAnchored?{frontAftBracesSkidAnchored:true}:{}),...(report.poseRig.frontDiagonalActuatorsSkidAnchored?{frontDiagonalActuatorsSkidAnchored:true}:{}),...(report.poseRig.frontMountingBarsSlide?{frontMountingBarsSlide:true}:{}),...(report.poseRig.rearLegSplay?{rearLegSplay:true}:{}),...(report.poseRig.rearSlidesCoupled?{rearSlidesCoupled:true}:{}),...(report.poseRig.rearSparUnitsFixed?{rearSparUnitsFixed:true}:{}),closedLinkagesSolved:false,
    pairMap:Object.fromEntries(pairControls(report).filter(p=>p.mirrorId).map(p=>[p.id,{mirror:p.mirrorId,factor:p.factor}])),
    joints:Object.fromEntries(report.joints.map(j=>[j.id,{value:cleaned[j.id],unit:j.manualControl.unit,
      axis:j.manualControl.axis,axisSource:j.manualControl.axisSource,parent:j.manualControl.parent}]))};
}
export function createPoseRig(report){
  const group=new THREE.Group();group.name='Manual undercarriage posing rig';
  const controls=pairControls(report);
  const nodes=new Map(),specs=new Map(report.joints.map(j=>[j.id,j]));
  const fixedFrames=new Map();
  for(const spec of report.fixedFrames??[]){
    const frame=new THREE.Group();frame.name=spec.id;
    const center=new THREE.Vector3(...spec.referenceCenter),axis=new THREE.Vector3(...spec.referenceAxis).normalize();
    frame.quaternion.setFromAxisAngle(axis,THREE.MathUtils.degToRad(spec.referenceDegrees));
    frame.position.copy(center).sub(center.clone().applyQuaternion(frame.quaternion));
    group.add(frame);fixedFrames.set(spec.id,frame);
  }
  for(const j of report.joints){const node=new THREE.Group();node.name=j.id;nodes.set(j.id,node);}
  for(const j of report.joints){
    const parent=j.manualControl.parent,parentNode=parent==='airframe'?group:fixedFrames.get(parent)??nodes.get(parent);
    if(!parentNode)throw new Error(`Missing parent ${parent}`);
    const parentAt=parent==='airframe'||fixedFrames.has(parent)?[0,0,0]:specs.get(parent).centerLocal;
    const node=nodes.get(j.id);node.userData.restPosition=new THREE.Vector3(...j.centerLocal).sub(new THREE.Vector3(...parentAt));
    node.position.copy(node.userData.restPosition);parentNode.add(node);
  }
  const strutSlides=createFrontStrutSlideRig(report,nodes);
  let values=zeroPose(report);
  function apply(next){
    values=cleanPose(report,next);
    for(const j of report.joints){
      const node=nodes.get(j.id),control=j.manualControl,axis=new THREE.Vector3(...control.axis).normalize();
      node.position.copy(node.userData.restPosition);node.quaternion.identity();
      const actual=values[j.id]+(control.zeroOffset??0);
      if(control.kind==='prismatic')node.position.addScaledVector(axis,actual/report.frame.metresPerLocalUnit);
      else node.quaternion.setFromAxisAngle(axis,THREE.MathUtils.degToRad(actual));
    }
    group.updateMatrixWorld(true);
    strutSlides.apply();group.updateMatrixWorld(true);
  }
  function setValue(id,value){
    const j=specs.get(id);if(!j||!Number.isFinite(value))throw new Error(`Invalid control ${id}`);
    const pair=controls.find(p=>p.id===id||p.mirrorId===id),next={...values,[pair.id]:id===pair.id?value:value/pair.factor};
    apply(next);
  }
  function attach(mesh,component){
    const owner=component.motionOwner;
    if(owner==='airframe')group.add(mesh);
    else if(fixedFrames.has(owner))fixedFrames.get(owner).add(mesh);
    else {
      const node=nodes.get(owner);if(!node)throw new Error(`Missing motion owner ${owner}`);
      const rod=strutSlides.rodParents.get(`${component.object}/${component.component}`);
      (rod??node).add(mesh);mesh.position.set(...specs.get(owner).centerLocal).negate();
      strutSlides.bind(mesh,component);
    }
  }
  return {group,nodes,fixedFrames,controls,attach,apply,setValue,strutSlides,get values(){return {...values};},snapshot:()=>poseSnapshot(report,values)};
}
