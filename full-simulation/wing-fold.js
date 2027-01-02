import {MathUtils,Vector3,Quaternion,Euler} from '../wing-root/vendor/three.module.js';
import {rootMount} from '../wing-root/structure.js';
import {wingStowPose,stowPhases} from '../eight-wing/stow-path.js';
import {flyingWingRotation,setBallRotation} from './flying-pose.js?v=flying-stagger-1';
export const DIVE_GLIDE_DEGREES=75;

function describeRotation(wing){
  const euler=new Euler().setFromQuaternion(wing.pin.quaternion,'ZYX');
  wing.pose.rotationDeg={x:MathUtils.radToDeg(euler.x),y:MathUtils.radToDeg(euler.y),z:MathUtils.radToDeg(euler.z)};
  wing.pose.rollDeg=wing.pose.rotationDeg.x;wing.pose.yawDeg=wing.pose.rotationDeg.y;wing.pose.ballDeg=-wing.pose.rotationDeg.z;
}

// Full stow uses the original assembly unchanged. Dive/glide also lifts only
// the upper aft pair to parallel the lower forward spans about the existing balls.
export function applyWingFold(assembly,progress,limitDegrees=90){
  assembly.setProgress(progress);
  const limit=MathUtils.clamp(limitDegrees,0,90);
  // Hold the raised flying pose while forward joints fold, then settle from
  // that start directly to the existing endpoint. Unstow reverses this path.
  for(const wing of assembly.wings.filter(w=>w.mount.name.includes('lower forward'))){
    const t=MathUtils.clamp((progress-stowPhases.forwardPivotStart)/(stowPhases.forwardPivotEnd-stowPhases.forwardPivotStart),0,1),settle=t*t*(3-2*t);
    if(settle<1){
      const end=wingStowPose(1,wing.mount).rotationDeg,target=new Quaternion().setFromEuler(new Euler(...['x','y','z'].map(axis=>MathUtils.degToRad(end[axis])),'ZYX'));
      setBallRotation(wing,flyingWingRotation(assembly,wing).slerp(target,settle));describeRotation(wing);
    }
  }
  assembly.group.updateMatrixWorld(true);
  if(limit===90)return;
  for(const wing of assembly.wings){
    wing.pose.foldDeg*=limit/90;
    wing.fold.rotation.y=-MathUtils.degToRad(wing.pose.foldDeg);
  }
  assembly.group.updateMatrixWorld(true);
  const t=MathUtils.clamp((progress-stowPhases.aftPivotStart)/(stowPhases.aftPivotEnd-stowPhases.aftPivotStart),0,1);
  const settle=t*t*(3-2*t),modeWeight=MathUtils.clamp((90-limit)/(90-DIVE_GLIDE_DEGREES),0,1);
  if(settle>0)for(const wing of assembly.wings.filter(w=>w.mount.name.includes('upper aft'))){
    const reference=assembly.wings.find(w=>w.mount.side===wing.mount.side&&w.mount.name.includes('lower forward'));
    const finalRotation=mount=>{
      const rotation=wingStowPose(1,mount).rotationDeg;
      return new Quaternion().setFromEuler(new Euler(...['x','y','z'].map(axis=>MathUtils.degToRad(rotation[axis])),'ZYX'));
    };
    const target=finalRotation(wing.mount),referenceTarget=finalRotation(reference.mount);
    const fold=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-MathUtils.degToRad(limit));
    // Resolve the approved end pose independently of the forward pair's current
    // animation frame, then travel to it during the existing aft settling stage.
    const inverse=wing.ball.matrixWorld.clone().invert();
    const from=new Vector3(1,0,0).applyQuaternion(fold).applyQuaternion(target);
    const to=new Vector3(1,0,0).applyQuaternion(fold).applyQuaternion(referenceTarget).transformDirection(reference.ball.matrixWorld).transformDirection(inverse);
    const correction=new Quaternion().setFromUnitVectors(from,to);
    wing.pose.diveLiftDeg=MathUtils.radToDeg(new Quaternion().angleTo(correction))*modeWeight*settle;
    correction.slerp(new Quaternion(),1-modeWeight);target.premultiply(correction);
    wing.pin.quaternion.identity().slerp(target,settle);
    wing.pin.position.set(rootMount.pinReach,0,0).applyQuaternion(wing.pin.quaternion).sub(new Vector3(rootMount.pinReach,0,0));
    describeRotation(wing);
  }
  assembly.group.updateMatrixWorld(true);
}
