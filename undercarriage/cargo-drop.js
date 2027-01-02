import {readPose,cleanPose} from './pose.js';
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(t*(t*6-15)+10);};
export function createCargoDropMotion(report,flight,cargo,gearMotion){
  const closed=readPose(report,JSON.stringify(flight)),open=readPose(report,JSON.stringify(cargo));
  if(!closed||!open)throw new Error('Cargo/flight pose does not match the current zero reference.');
  const rampIds=report.joints.filter(j=>/^[HA]-/.test(j.id)&&!/-L/.test(j.id)).map(j=>j.id);
  const gearIds=report.joints.filter(j=>/^[FB]-/.test(j.id)&&!/-L/.test(j.id)).map(j=>j.id);
  const score=(values,target)=>rampIds.reduce((n,id)=>n+(values[id]-target[id])**2,0);
  function isOpen(values){return gearMotion.isStowed(values)&&score(values,open)<score(values,closed);}
  function createTransition(current,drop){
    const start=cleanPose(report,current),target=drop?open:closed;
    const needsStow=gearIds.some(id=>Math.abs(start[id]-gearMotion.stowedPose[id])>.0001);
    const gear=needsStow?gearMotion.createTransition(start,true):null;
    const gearDuration=gear?.duration??0,rampStart=gear?gear.at(gearDuration):start;
    const duration=gearDuration+4500;
    const h=report.joints.find(j=>j.id==='H-01'),threshold=-13-(h.manualControl.zeroOffset??0);
    function at(elapsed){
      if(gear&&elapsed<gearDuration)return gear.at(elapsed);
      const time=Math.max(0,Math.min(4500,elapsed-gearDuration)),t=ease(time/4500),values={...rampStart};
      for(const id of rampIds)values[id]=rampStart[id]+(target[id]-rampStart[id])*t;
      values['A-R01']=0;
      const ramp=values['H-01'];
      if(drop){
        const begin=Math.max(rampStart['H-01'],threshold),p=Math.max(0,Math.min(1,(ramp-begin)/(target['H-01']-begin||1)));
        values['H-02']=rampStart['H-02']+(target['H-02']-rampStart['H-02'])*p**3;
      }else {
        const p=rampStart['H-01']<=threshold?1:Math.max(0,Math.min(1,(ramp-rampStart['H-01'])/(threshold-rampStart['H-01'])));
        values['H-02']=rampStart['H-02']+(target['H-02']-rampStart['H-02'])*(1-(1-p)**3);
      }
      if(time===4500)for(const id of rampIds)values[id]=target[id];
      return cleanPose(report,values);
    }
    return {duration,at,drop,gearDuration};
  }
  return {isOpen,createTransition};
}
