import {Vector3,Quaternion,MathUtils} from '../wing-root/vendor/three.module.js';
import {rootMount} from '../wing-root/structure.js';
const poses=new WeakMap();

// Derive flying stagger from the unchanged socket frames in aircraft space.
// A ball rotation raises only lower forward; no socket centre/cant is moved.
function flyingPoses(assembly){
  if(poses.has(assembly))return poses.get(assembly);
  const result=new Map(assembly.wings.map(wing=>[wing,{rotation:new Quaternion(),raiseDeg:0}]));
  const elevation=wing=>{
    wing.wrapper.updateMatrix();const span=new Vector3(1,0,0).transformDirection(wing.wrapper.matrix);
    return Math.atan2(span.y,Math.hypot(span.x,span.z));
  };
  for(const side of [-1,1]){
    const pair=name=>assembly.wings.find(wing=>wing.mount.side===side&&wing.mount.name.includes(name));
    const forward=pair('lower forward'),aft=pair('lower aft'),upperGap=elevation(pair('upper forward'))-elevation(pair('upper aft'));
    const raise=upperGap-(elevation(forward)-elevation(aft));
    result.set(forward,{rotation:new Quaternion().setFromAxisAngle(new Vector3(0,0,1),raise),raiseDeg:MathUtils.radToDeg(raise)});
  }
  poses.set(assembly,result);return result;
}
export function flyingWingRotation(assembly,wing){return flyingPoses(assembly).get(wing).rotation.clone();}
export function flyingRaiseDegrees(assembly,wing){return flyingPoses(assembly).get(wing).raiseDeg;}
export function setBallRotation(wing,rotation){
  wing.pin.quaternion.copy(rotation);
  wing.pin.position.set(rootMount.pinReach,0,0).applyQuaternion(rotation).sub(new Vector3(rootMount.pinReach,0,0));
}
