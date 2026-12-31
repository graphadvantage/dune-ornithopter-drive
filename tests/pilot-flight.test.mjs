import assert from 'node:assert/strict';
import test from 'node:test';
import {model,section} from './kinematics-harness.mjs';
function finish(job){let step,count=0;while(!(step=job.next()).done){assert.ok(++count<100000);}return step.value;}
const solve=(...inputs)=>finish(model.pilot(...inputs));
const pose=(point,length,phase)=>model.kinematics(phase,point.bladeAngleDeg,point.forwardSpeedMps,point.climbSpeedMps,point.frequencyHz,length,point.patternScale);
// Independent balance: own phase grid and blade rotation, not the solver's sampler.
function forces(point,length){
  let lift=0,push=0;const n=500;
  for(let i=0;i<n;i++){const r=section(pose(point,length,(i+.5)/n*2*Math.PI),length).reaction;lift-=r[1];push+=r[2];}
  const grams=.5*1.225*model.wingArea(length)*1000/9.80665/n;return {lift:lift*grams,push:push*grams};
}
test('eight wings, jets and JATO carry the 8500 kg takeoff weight and beat drag at every slider setting',()=>{
  assert.equal(model.vehicle.wings,8);assert.equal(model.vehicle.emptyKg,5500);assert.equal(model.vehicle.maxTakeoffKg,8500);
  for(const [forward,climb]of [[0,0],[.02,0],[.3,0],[.7,0],[1,0],[-1,0],[0,.5],[0,1],[0,-.5],[0,-1],[.7,.7],[-.7,-.7]]){
    const point=solve(forward,climb,null,10,340),{lift,push}=forces(point,10);
    const speed=Math.hypot(point.forwardSpeedMps,point.climbSpeedMps),drag=model.resistance(point.forwardSpeedMps,point.climbSpeedMps,10);
    const jets=model.jets(point.forwardSpeedMps,point.climbSpeedMps,10);
    const needLift=8500000/8-point.jatoKg*1000/8-jets.upGrams+(speed?drag*point.climbSpeedMps/speed:0);
    const needPush=(speed?drag*point.forwardSpeedMps/speed:0)-jets.forwardGrams;
    assert.equal(point.loadFraction,1);
    assert.ok(Math.hypot(lift-needLift,push-needPush)<needLift*.012,JSON.stringify({forward,climb,lift,needLift,push,needPush}));
  }
});
test('jets push straight up in hover and tilt smoothly forward, never exceeding their thrust',()=>{
  for(const length of [1,10]){const thrust=2100000/8*model.wingArea(length)/model.wingArea(10);let last=-1;
  for(let i=0;i<=40;i++){
    const p=solve(i/40,0,null,length,340),j=model.jets(p.forwardSpeedMps,0,length);
    assert.ok(Math.abs(Math.hypot(j.forwardGrams,j.upGrams)-thrust)<1);
    assert.ok(p.jetTiltDeg>last&&p.jetTiltDeg-Math.max(0,last)<8&&p.jetTiltDeg<70,`${i}: ${last} to ${p.jetTiltDeg}`);
    if(i===0)assert.equal(p.jetTiltDeg,0);last=p.jetTiltDeg;
  }
  assert.ok(last>45);}
});
test('JATO gives full lift in hover and climb and fades out in cruise and descent',()=>{
  assert.equal(solve(0,0,null,10,340).jatoKg,1500);assert.equal(solve(0,1,null,10,340).jatoKg,1500);
  let last=Infinity;for(const v of [0,5,10,20,40,90]){const kg=model.jato(v,0);assert.ok(kg<last);assert.equal(kg,model.jato(-v,0));last=kg;}
  assert.ok(last<10&&model.jato(0,-20)<75);
});
test('speed grows smoothly from hover with no jump, in every direction',()=>{
  for(const [forward,climb]of [[1,0],[0,1],[0,-1]]){
    const top=solve(forward,climb,null,10,340).topSpeedMps;let last=solve(0,0,null,10,340);
    for(let i=1;i<=40;i++){
      const d=i/40,p=solve(forward*d,climb*d,null,10,340),speed=Math.hypot(p.forwardSpeedMps,p.climbSpeedMps);
      assert.ok(Math.abs(speed-d*top)<top*.02,`${d}: ${speed} of ${top}`);
      assert.ok(Math.abs(Math.log(p.frequencyHz/last.frequencyHz))<.1&&Math.abs(p.bladeAngleDeg-last.bladeAngleDeg)<4.5,JSON.stringify({d,p,last}));
      last=p;
    }
  }
});
test('level-flight power dips below hover at moderate speed and climbs steeply near top speed',()=>{
  const power=d=>solve(d,0,null,10,340).actuatorPowerWatts;
  assert.ok(power(.2)<power(0)*.9&&power(1)>power(0)*1.6);
  assert.ok(solve(1,0,null,10,340).forwardSpeedMps>85);
});
test('reverse mirrors forward',()=>{
  const forward=solve(.5,.2,null,1,340),reverse=solve(-.5,.2,null,1,340);
  assert.deepEqual({...reverse,forwardSpeedMps:-reverse.forwardSpeedMps,jetTiltDeg:-reverse.jetTiltDeg},{...forward});
});
test('a manual frequency too slow to lift reports the lost weight instead of hiding it',()=>{
  const slow=solve(0,0,3,10,340),stopped=solve(0,0,0,10,340);
  assert.equal(slow.frequencyHz,3);assert.ok(slow.loadFraction>.43&&slow.loadFraction<.6);
  const carried=(8500*slow.loadFraction-3600)*1000/8;assert.ok(Math.abs(forces(slow,10).lift-carried)<carried*.02);
  assert.equal(stopped.frequencyHz,0);assert.ok(Math.abs(stopped.loadFraction-3600/8500)<1e-12);
});
test('low tip limits carry less weight but can still maneuver; a zero limit stops flapping',()=>{
  const point=solve(1,0,null,10,100);
  assert.ok(point.loadFraction>.43&&point.loadFraction<.6&&point.forwardSpeedMps>9,JSON.stringify(point));
  for(const [forward,climb]of [[-1,0],[0,1],[0,-1]]){const p=solve(forward,climb,null,10,50);assert.ok(p.peakTipSpeedMps<=50);}
  const stopped=solve(1,1,null,10,0);assert.equal(stopped.frequencyHz,0);assert.equal(stopped.forwardSpeedMps,0);
});
test('repeated settings reuse the completed point',()=>{
  const first=solve(.5,0,null,1,340),job=model.pilot(.5,0,null,1,340);
  assert.equal(job.next().done,false);assert.equal(job.next().value,first);
});
