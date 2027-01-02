import * as THREE from '../wing-root/vendor/three.module.js';
import {createFrontActuatorGuides} from './front-actuator-guides.js?v=landing-gear-2';
import {createPoseRig,readPose,cleanPose,zeroPose,pairControls} from './pose.js';
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(t*(t*6-15)+10);};
export function alignStowedFrontGear(report,values){
  const solver=createPoseRig(report),pose={...values};
  // Align each right-hand linkage in plan, retaining the requested lift and
  // the catalog's reciprocal left controls. Do not rewrite measured axes.
  for(const [id,from,to] of [['F-R02','F-R02','F-R03'],['F-R03','F-R03','F-R04']]){
    const error=()=>{solver.apply(pose);return solver.nodes.get(to).getWorldPosition(new THREE.Vector3()).x-solver.nodes.get(from).getWorldPosition(new THREE.Vector3()).x;};
    for(let i=0;i<16;i++){
      const e=error();if(Math.abs(e)<1e-7)break;
      pose[id]+=.02;const derivative=(error()-e)/.02;pose[id]-=.02;
      if(Math.abs(derivative)<1e-8)throw new Error('Cannot align stowed front links with the current pivot axes.');
      pose[id]-=Math.max(-5,Math.min(5,e/derivative));
    }
  }
  return cleanPose(report,pose);
}
export function frontPlanAlignment(report,values){
  const rig=createPoseRig(report);rig.apply(values);
  return ['R','L'].flatMap(side=>[['02','03'],['03','04']].map(([a,b])=>{
    const vector=rig.nodes.get(`F-${side}${b}`).getWorldPosition(new THREE.Vector3()).sub(rig.nodes.get(`F-${side}${a}`).getWorldPosition(new THREE.Vector3()));
    return {side,link:`${a}–${b}`,crossTrackM:vector.x*report.frame.metresPerLocalUnit,
      angleDegrees:THREE.MathUtils.radToDeg(Math.atan2(Math.abs(vector.x),Math.abs(vector.z)))};
  }));
}
export function createLandingGearMotion(report,flight){
  const supplied=readPose(report,JSON.stringify(flight));
  if(!supplied)throw new Error('Flight pose does not match the current zero reference.');
  const guides=createFrontActuatorGuides(report);
  const stowedPose=guides.solve(alignStowedFrontGear(report,supplied)).values,parkedPose=zeroPose(report);
  const pairs=pairControls(report).filter(p=>/^[FB]-/.test(p.id));
  const frontFold=pairs.filter(p=>/^F-R0[4-9]$/.test(p.id)).map(p=>p.id);
  const rear=pairs.filter(p=>p.id.startsWith('B-')).map(p=>p.id);
  function isStowed(values){
    const score=target=>pairs.reduce((sum,p)=>sum+((values[p.id]-target[p.id])/(p.joint.manualControl.kind==='prismatic'?.5:180))**2,0);
    return score(stowedPose)<score(parkedPose);
  }
  function createTransition(current,stow){
    const start=cleanPose(report,current),target=stow?stowedPose:parkedPose,stages=[];
    let last={...start},duration=0;
    function add(changes,time){
      if(Object.entries(changes).every(([id,v])=>Math.abs(last[id]-v)<.00005))return;
      const end=cleanPose(report,{...last,...changes});stages.push({start:duration,end:duration+time,from:last,to:end,ids:Object.keys(changes)});duration+=time;last=end;
    }
    const fold=Object.fromEntries(frontFold.map(id=>[id,target[id]]));
    if(stow){
      add({'F-R10':0},1000);
      add({'F-R01':stowedPose['F-R01'],'F-R02':-90,'F-R03':stowedPose['F-R03']},2000);
      add(fold,2000);
      add({'F-R10':stowedPose['F-R10'],'F-R02':stowedPose['F-R02']},1500);
    }else {
      add({'F-R10':0,'F-R02':-90},1500);
      add({'F-R01':0,'F-R02':0,'F-R03':0},2000);
      add(fold,2000);
    }
    duration=Math.max(duration,1500);
    function at(elapsed){
      const t=Math.max(0,Math.min(duration,elapsed)),values={...start};
      for(const stage of stages){
        if(t<stage.start)break;
        const blend=ease((t-stage.start)/(stage.end-stage.start));
        for(const id of stage.ids)values[id]=stage.from[id]+(stage.to[id]-stage.from[id])*blend;
      }
      const progress=ease(t/duration);
      for(const id of rear)values[id]=start[id]+(target[id]-start[id])*progress;
      if(t===duration)for(const pair of pairs)values[pair.id]=target[pair.id];
      if(t===duration||report.poseRig.frontUpperSeatsOnStrut)return cleanPose(report,values);
      const guided=guides.solve(values).values,weight=Math.sin(Math.PI*t/duration)**2;
      for(const id of ['F-R06','F-R08'])values[id]+=(guided[id]-values[id])*weight;
      return cleanPose(report,values);
    }
    return {duration,at,stow};
  }
  return {stowedPose,parkedPose,isStowed,createTransition};
}
