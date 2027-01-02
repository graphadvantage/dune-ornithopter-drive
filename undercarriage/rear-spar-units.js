// Retain the inspected H-01=-20 degree alignment while attaching the existing
// rear gear directly to the airframe. These fixed frames add no moving joint.
export const rearSparReferenceDegrees=-20;
export function withRearSparUnits(catalog){
  const report=structuredClone(catalog),hinge=report.joints.find(j=>j.id==='H-01');
  report.fixedFrames=['R','L'].map(side=>({id:`rear-spar-${side}`,parent:'airframe',
    label:`Fixed rear airframe reference ${side}`,referenceCenter:hinge.centerLocal,
    referenceAxis:hinge.manualControl.axis,referenceDegrees:rearSparReferenceDegrees}));
  for(const side of ['R','L']){
    const frame=`rear-spar-${side}`,hub=report.joints.find(j=>j.id===`B-${side}01`);
    hub.manualControl.parent=frame;hub.proposedParent=frame;
    hub.label=`Airframe transverse hub ${side}`;
    hub.notes='Existing B-01 axle attached directly to the fixed airframe reference. The original B-01 bearing hardware and downstream B-02 gear branch articulate on their existing axes; only the support spars stay fixed at their zero alignment.';
    for(const component of (side==='R'?[7]:[8])){
      const fixed=report.components.find(c=>c.object==='apparel'&&c.component===component);
      fixed.motionOwner=frame;fixed.studyGroup='rear';fixed.displayColor='#6d818d';
      if(component===7||component===8)fixed.role=`fixed airframe rear support spar ${side}`;
    }
    const spar=report.components.find(c=>c.object==='apparel'&&c.component===(side==='R'?3:4));
    spar.motionOwner=frame;spar.role=`fixed airframe two-cutout spar ${side}`;spar.studyGroup='rear';spar.displayColor='#6d818d';
  }
  report.poseRig.rearSparUnitsFixed=true;
  return report;
}
