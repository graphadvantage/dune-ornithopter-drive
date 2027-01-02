// Anchor each aft brace at the existing skid-side lower-seat locator. Keep its
// upper end free; no rod stretching or upper-end linkage closure is introduced.
export function withFrontAftBraces(catalog){
  const report=structuredClone(catalog);
  for(const side of ['R','L']){
    const lower=report.joints.find(j=>j.id===`F-${side}08`),upper=report.joints.find(j=>j.id===`F-${side}09`);
    lower.manualControl.parent=`F-${side}05`;lower.proposedParent=`F-${side}05`;
    upper.manualControl.parent=lower.id;upper.proposedParent=lower.id;
    lower.notes='Aft brace anchored to the front skid at its lower seat. This slider pivots the rigid brace about that skid-carried locator; the upper end is free. The source seat is square-ended and the existing center/axis remain provisional.';
    upper.notes='Upper-seat locator follows the free end of F-08. Its slider changes only the local locator orientation; it cannot move the brace lower end off the skid.';
  }
  report.poseRig.frontAftBracesSkidAnchored=true;
  return report;
}
