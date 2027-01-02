// One-ended diagonal actuators: the lower axle is carried by the skid, the
// actuator rotates about that axle, and the upper pin follows its free end.
export function withFrontDiagonalActuators(catalog){
  const report=structuredClone(catalog);
  for(const side of ['R','L']){
    const lower=report.joints.find(j=>j.id===`F-${side}06`);
    const upper=report.joints.find(j=>j.id===`F-${side}07`);
    lower.manualControl.parent=`F-${side}05`;lower.proposedParent=`F-${side}05`;
    upper.manualControl.parent=lower.id;upper.proposedParent=lower.id;
    lower.notes='Diagonal actuator anchored to the skid at this lower pin. This slider pivots the rigid actuator about the skid-carried axle. Its upper end is free and carries F-07; no upper-end closure or length change is imposed.';
    upper.notes='Upper pin carried by the free end of the diagonal actuator F-06. This slider rotates only the upper pin hardware about its own axle; it cannot pull the actuator lower end off the skid.';
  }
  report.poseRig.frontDiagonalActuatorsSkidAnchored=true;
  return report;
}
