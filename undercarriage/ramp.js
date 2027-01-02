import {cleanPose,zeroPose} from './pose.js';
import {flangeReferenceDegrees} from './ramp-hull.js';

const ease=t=>t*t*t*(t*(t*6-15)+10);
// Independent ramp hardware only: the airframe-mounted rear gear is never a
// solver variable. No ground-contact corrections or camera operations occur.
export function createRampMotion(report){
  const joint=id=>report.joints.find(j=>j.id===id);
  const relative=(id,absolute)=>absolute-(joint(id).manualControl.zeroOffset??0);
  const rampDownPose=zeroPose(report);
  const landedPose=cleanPose(report,{...rampDownPose,
    'H-01':relative('H-01',flangeReferenceDegrees),'H-02':relative('H-02',130),
    'A-R01':0,'A-R03':relative('A-R03',20),'A-R04':relative('A-R04',20)});
  const driven=['H-01','H-02','A-R01','A-R03','A-R04'];
  function createTransition(current,lower){
    const start=cleanPose(report,current),target=lower?rampDownPose:landedPose;
    const startRamp=start['H-01'],endRamp=target['H-01'];
    const threshold=relative('H-01',-13),fold=relative('H-02',130);
    const duration=4500;
    function at(elapsed){
      const t=ease(Math.max(0,Math.min(1,elapsed/duration))),values={...start};
      for(const id of driven)values[id]=start[id]+(target[id]-start[id])*t;
      // The hook follows its ramp parent without any independent pivoting.
      values['A-R01']=0;
      const ramp=values['H-01'];
      if(!lower){
        const p=startRamp<=threshold?1:Math.max(0,Math.min(1,(ramp-startRamp)/(threshold-startRamp)));
        values['H-02']=start['H-02']+(fold-start['H-02'])*(1-(1-p)**3);
      }else {
        const begin=Math.max(startRamp,threshold),p=Math.max(0,Math.min(1,(ramp-begin)/(endRamp-begin||1)));
        values['H-02']=start['H-02']+(target['H-02']-start['H-02'])*p**3;
      }
      if(elapsed>=duration)for(const id of driven)values[id]=target[id];
      return cleanPose(report,values);
    }
    return {duration,at};
  }
  return {createTransition,rampDownPose,landedPose};
}
