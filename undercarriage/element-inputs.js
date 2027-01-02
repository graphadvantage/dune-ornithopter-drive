import {pairControls} from './pose.js';

// Keep inputs that move structure, including parents with no directly owned
// mesh. Locator-only and upper-fastener-only rotations remain in pose data.
export function elementInputs(report){
  const joints=new Map(report.joints.map(j=>[j.id,j])),useful=new Set();
  for(const component of report.components){
    if(/fastener/i.test(component.role))continue;
    let owner=component.motionOwner;
    while(joints.has(owner)){
      useful.add(owner);owner=joints.get(owner).manualControl.parent;
    }
  }
  return pairControls(report).filter(pair=>(useful.has(pair.id)||useful.has(pair.mirrorId))
    && !(report.poseRig.frontUpperSeatsOnStrut&&/^F-R0[68]$/.test(pair.id)));
}
