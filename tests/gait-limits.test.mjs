import assert from 'node:assert/strict';
import test from 'node:test';
import {model} from './kinematics-harness.mjs';
const finish=job=>{let step,count=0;while(!(step=job.next()).done)assert.ok(++count<100000);return step.value;};
const deg=180/Math.PI;
function shape(forward,climb,frequency,length,command=Infinity){
  let stroke=0,sweep=0,aoa=0;
  for(let i=0;i<120;i++){const k=model.kinematics(i/120*2*Math.PI,22,forward,climb,frequency,length,command);
    stroke=Math.max(stroke,Math.abs(k.strokeRad)*deg);sweep=Math.max(sweep,Math.abs(k.sweepRad)*deg);
    if(k.powerBlend>.95)aoa=Math.max(aoa,Math.abs(k.targetAoADeg));}
  return {stroke,sweep,aoa,travel:2*(length+.4)*Math.sin(stroke/deg)};
}
test('no giant patterns in fast forward or reverse flight at any wing length',()=>{
  for(const length of [1,3,5,10])for(const speed of [-60,-40,40,60]){
    const s=shape(speed,0,20,length);assert.ok(s.travel<4.1,JSON.stringify({length,speed,s}));assert.ok(s.sweep<s.stroke);}
  assert.ok(shape(45,0,20,10).stroke<shape(10,0,20,10).stroke);
});
test('sweep shrinks as frequency rises at the 340 m/s limit on a 10 m wing',()=>{
  let previous=Infinity;
  for(const frequency of [24,30,40]){
    const p=finish(model.constrainPattern(1,0,1,10,340,frequency,1));
    const s=shape(p.forwardSpeedMps,0,frequency,10,p.patternCommandGrams);
    assert.ok(p.peakTipSpeedMps<=340);assert.ok(s.stroke<previous*.9,`${frequency} Hz: ${s.stroke} vs ${previous}`);previous=s.stroke;}
});
test('blade angle is steep at low speed and in climb, shallow in fast forward flight',()=>{
  const at=(v,c)=>shape(v,c,20,10).aoa;
  assert.ok(at(5,0)>at(20,0)&&at(20,0)>at(50,0));assert.ok(at(5,0)>at(50,0)*1.8);
  assert.ok(at(0,30)>38&&at(0,30)>at(30,0)*1.3);
});
test('full forward at 10 m uses a compact, faster stroke within power and tip limits',()=>{
  const p=finish(model.pilot(1,0,null,10,340)),s=shape(p.forwardSpeedMps,0,p.frequencyHz,10,p.patternCommandGrams);
  assert.ok(p.frequencyHz>15&&p.frequencyHz<32);assert.ok(s.travel<4);assert.ok(p.forwardSpeedMps>50);
  assert.ok(p.peakTipSpeedMps<=340&&p.actuatorPowerWatts<=p.requestedPowerWatts);
});
test('carbon wing mass follows dimensions and inertia costs power that rises with frequency',()=>{
  const short=model.wingMass(1,.4),long=model.wingMass(10,.4);
  assert.ok(long.massKg>30&&long.massKg<40);assert.ok(long.massKg/short.massKg>9&&long.massKg/short.massKg<10);
  assert.ok(long.inertiaKgM2<long.massKg*10.4**2/3*1.05&&long.inertiaKgM2>long.massKg*10.4**2/4);
  const power=f=>model.pilotCycle(40,0,f,10,false,128).inertialPowerWatts;
  assert.ok(Math.abs(power(20)/power(10)-8)<.4,'fixed pattern: kinetic energy x rate scales as frequency cubed');
});
