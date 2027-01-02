import * as THREE from '../wing-root/vendor/three.module.js';

// User-proposed actuator: a translating carriage ahead of each existing B-01
// rotation. This extends the study rig; the authored survey/mesh stays intact.
export function withRearSlides(catalog){
  const report=structuredClone(catalog);
  const hinge=report.joints.find(j=>j.id==='H-01'),kick=report.joints.find(j=>j.id==='H-02');
  const direction=new THREE.Vector3(...hinge.centerLocal).sub(new THREE.Vector3(...kick.centerLocal));
  direction.x=0;direction.normalize();
  for(const side of ['R','L']){
    const hub=report.joints.find(j=>j.id===`B-${side}01`),id=`B-${side}00`;
    const slide={...structuredClone(hub),id,label:`Rear hub ramp slide ${side}`,status:'user_proposed_slide',
      axis:direction.toArray(),components:[],proposedParent:'H-01',displayColor:'#148eaa',visualAssembly:'B-00',
      notes:'Proposed actuator carries B-'+side+'01 and all rear-leg descendants forward parallel to the ramp. Zero is ramp down. The 3 m UI travel is exploratory, not a measured rail stop; no authored carriage geometry is invented.',
      manualControl:{kind:'prismatic',axis:direction.toArray(),axisSource:'user-proposed ramp parallel',parent:'H-01',unit:'m',min:0,max:3,step:.001,coupling:'rear-ramp-slide'}};
    hub.manualControl.parent=id;report.joints.splice(report.joints.indexOf(hub),0,slide);
  }
  report.poseRig.controlCount+=1;report.poseRig.rearSlidesCoupled=true;
  return report;
}
