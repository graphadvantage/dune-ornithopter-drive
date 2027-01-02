import * as THREE from '../wing-root/vendor/three.module.js';

// A proposed additional articulation at the existing clevis center. The static
// authored mesh establishes the center, but does not establish this extra DoF.
export function withRearLegSplay(catalog){
  const report=structuredClone(catalog);
  for(const side of ['R','L']){
    const clevis=report.joints.find(j=>j.id===`B-${side}03`);
    const leg=report.joints.find(j=>j.id===`B-${side}04`);
    const pin=new THREE.Vector3(...clevis.manualControl.axis).normalize();
    const span=new THREE.Vector3(...leg.centerLocal).sub(new THREE.Vector3(...clevis.centerLocal));
    // Longitudinal clevis direction, perpendicular to the existing pin axis.
    const axis=span.addScaledVector(pin,-span.dot(pin)).normalize().toArray();
    const id=`B-${side}07`;
    const joint={id,label:`Main rear leg splay ${side}`,group:'rear',
      centerLocal:[...clevis.centerLocal],centerM:[...clevis.centerM],axis,
      status:'user_requested_dof',proposedParent:clevis.id,components:[],
      displayColor:'#b9518b',visualAssembly:'B-07',rotationLimitsDegrees:null,
      notes:'Proposed independent splay articulation at the existing short upper clevis pin center. Carries the main upper leg, lower knuckle and skid, leaving the clevis and airframe mounts fixed. Zero preserves the approved stance. Range is exploratory; no mechanical stops or collision limits are inferred from this static mesh.',
      manualControl:{kind:'revolute',axis,axisSource:'provisional',parent:clevis.id,
        unit:'deg',min:-90,max:90,step:.05,coupling:null}};
    report.joints.splice(report.joints.indexOf(leg),0,joint);
    leg.manualControl.parent=id;leg.proposedParent=id;
  }
  report.poseRig.rearLegSplay=true;report.poseRig.controlCount+=1;
  return report;
}
