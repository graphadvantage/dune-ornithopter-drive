// Independent bracket rotation around the horizontal transverse
// direction at the bracket. The bars retain their existing translation-only F-01 owners.
export function withFrontBracketLift(catalog){
  const report=structuredClone(catalog);
  for(const side of ['R','L']){
    const slide=report.joints.find(j=>j.id===`F-${side}01`),swivel=report.joints.find(j=>j.id===`F-${side}02`);
    const id=`F-${side}10`,components=(side==='R'?[134,135,136]:[138,139,140]).map(component=>({object:'Fuz',component}));
    const axis=[1,0,0],color='#39735b';
    report.joints.splice(report.joints.indexOf(swivel),0,{id,label:`Front bracket lift ${side}`,group:'front',
      centerLocal:[...slide.centerLocal],centerM:[...slide.centerM],axis,components,
      status:'user_requested_dof',proposedParent:slide.id,displayColor:color,visualAssembly:'F-10',rotationLimitsDegrees:null,
      notes:'Additional bracket lift about the horizontal transverse direction through the F-01 bracket locator. Positive paired input lifts both gear assemblies. Bracket cheeks/back plate and the downstream front gear rotate together; the sliding bars do not rotate. Center is the existing bracket locator, not a separately authored bearing. Range is exploratory.',
      manualControl:{kind:'revolute',axis,axisSource:'provisional',parent:slide.id,unit:'deg',min:-180,max:180,step:.05,coupling:null}});
    swivel.manualControl.parent=id;swivel.proposedParent=id;
    for(const c of components){const member=report.components.find(m=>m.object===c.object&&m.component===c.component);member.motionOwner=id;member.displayColor=color;member.visualAssembly='F-10';}
    slide.components=slide.components.filter(c=>!components.some(m=>m.object===c.object&&m.component===c.component));
    slide.notes='Paired mounting bars slide aft along the fixed midline chassis. F-10 carries the bracket and front gear for independent lift rotation.';
  }
  report.poseRig.frontBracketLift=true;report.poseRig.controlCount+=1;
  return report;
}
