// The brackets are rigidly attached to the paired inner mounting bars. Each
// bar translates along the fixed midline chassis element under the F-01 slide.
export function withFrontSlidingBars(catalog){
  const report=structuredClone(catalog);
  for(const [side,component] of [['R',128],['L',129]]){
    const owner=`F-${side}01`,slide=report.joints.find(j=>j.id===owner);
    const bar=report.components.find(c=>c.object==='Fuz'&&c.component===component);
    bar.motionOwner=owner;bar.role=`${side==='R'?'right':'left'} sliding bracket mounting bar`;
    bar.displayColor=slide.displayColor;bar.visualAssembly='F-01';
    slide.components.push({object:'Fuz',component});
    slide.notes='Bracket cheeks and back plate are fixed to this mounting bar. The paired bars slide aft along the fixed midline chassis frame together, carrying the existing front gear branches. No relative bracket/bar motion.';
  }
  report.poseRig.frontMountingBarsSlide=true;
  return report;
}
