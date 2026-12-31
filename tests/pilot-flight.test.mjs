import assert from 'node:assert/strict';
import test from 'node:test';
import {model,rotate} from './kinematics-harness.mjs';
function finish(job){let step,count=0;while(!(step=job.next()).done){assert.ok(++count<100000);}return step.value;}
const solve=(...inputs)=>finish(model.pilot(...inputs));
function densePeak(point,length){
  if(point.frequencyHz===0)return Math.hypot(point.forwardSpeedMps,point.climbSpeedMps);
  let peak=0;const h=.002,factor=2*Math.PI*point.frequencyHz/(2*h*3.25),radius=1.3+3.25*length;
  for(let i=0;i<2048;i++){
    const phase=(i+.37)/2048*2*Math.PI;
    const a=model.kinematics(phase-h,22,point.forwardSpeedMps,point.climbSpeedMps,point.frequencyHz,length,point.patternCommandGrams ?? Infinity);
    const before=rotate([radius,a.tipBendY,a.tipSweepZ],a.quat);
    const b=model.kinematics(phase+h,22,point.forwardSpeedMps,point.climbSpeedMps,point.frequencyHz,length,point.patternCommandGrams ?? Infinity);
    const after=rotate([radius,b.tipBendY,b.tipSweepZ],b.quat);
    peak=Math.max(peak,Math.hypot((after[0]-before[0])*factor,(after[1]-before[1])*factor+point.climbSpeedMps,(after[2]-before[2])*factor-point.forwardSpeedMps));
  }
  return peak;
}
test('neutral pilots retain the existing 8 Hz hover; small linear power demands change frequency and produce computed speeds',()=>{
  const hover=solve(0,0,null,1,340);assert.equal(hover.frequencyHz,8);assert.equal(hover.forwardSpeedMps,0);assert.equal(hover.climbSpeedMps,0);
  const low=solve(.01,0,null,1,340),more=solve(.05,0,null,1,340);
  assert.ok(low.frequencyHz>0&&low.frequencyHz<=60&&more.frequencyHz>0&&more.frequencyHz<=60);
  const reference=finish(model.powerReference(1,340));
  for(const [point,demand]of [[low,.01],[more,.05]]){
    assert.ok(Math.abs(point.requestedPowerWatts-(reference.hoverWatts+demand*(reference.maximumWatts-reference.hoverWatts)))<1e-6);
    assert.ok(point.actuatorPowerWatts<=point.requestedPowerWatts);
  }
  assert.ok(low.forwardSpeedMps>0&&more.forwardSpeedMps>low.forwardSpeedMps);
  assert.equal(more.climbSpeedMps,0);
});
test('automatic operating points respect the wingtip cap on a denser independent phase grid across lengths and pilot directions',()=>{
  for(const length of [1,5,10])for(const [forward,climb]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const point=solve(forward,climb,null,length,340);
    assert.ok(point.frequencyHz>=0&&point.frequencyHz<=60);
    assert.ok(point.peakTipSpeedMps<=340);
    assert.ok(point.actuatorPowerWatts<=point.requestedPowerWatts);
    assert.ok(point.validated);
    assert.ok(Math.abs(point.availableThrustGrams-point.directionalThrustGrams)<Math.max(.1,point.directionalThrustGrams*.001));
    for(const candidate of point.thrustCurve.filter(p=>p.validated)){
      const score=(thrust,power)=>Math.log(thrust)-.2*Math.log(power);
      assert.ok(score(candidate.thrustGrams,candidate.powerWatts)<=score(point.directionalThrustGrams,point.actuatorPowerWatts)+1e-3);
    }
    if(point.frequencyHz>0)assert.ok(densePeak(point,length)<=340.01,JSON.stringify({length,forward,climb,point}));
    if(forward!==0)assert.equal(Math.sign(point.forwardSpeedMps),Math.sign(forward));
    if(climb!==0)assert.equal(Math.sign(point.climbSpeedMps),Math.sign(climb));
  }
});
test('reverse mirrors forward without using the pilot number as a speed target',()=>{
  const forward=solve(.5,0,null,1,340),reverse=solve(-.5,0,null,1,340);
  assert.ok(Math.abs(forward.forwardSpeedMps+reverse.forwardSpeedMps)<.01);
  assert.ok(Math.abs(forward.frequencyHz-reverse.frequencyHz)<.01);
  assert.notEqual(forward.forwardSpeedMps,.5);
});
test('manual frequency bypasses the tip cap and thrust remains uncapped; a zero auto tip limit stops flapping',()=>{
  const manual=solve(1,0,60,10,340);
  assert.equal(manual.frequencyHz,60);assert.ok(manual.peakTipSpeedMps>340);
  const force=model.force(manual.forwardSpeedMps,0,manual.frequencyHz,10,Infinity);
  assert.equal(force.isLimited,false);assert.ok(force.effectiveThrustGrams>100000);
  const stopped=solve(1,1,null,10,0);assert.equal(stopped.frequencyHz,0);assert.equal(stopped.forwardSpeedMps,0);assert.equal(stopped.climbSpeedMps,0);
});

test('joint frequency and sweep search improves full-size forward thrust without frequency-dependent resistance',()=>{
  const point=solve(1,0,null,10,340);
  const baseline=finish(model.baselinePilot(1,0,null,10,340));
  // Both searches now share the compact gait. The earlier 669ac11 gait reached 45.2 m/s here.
  assert.ok(point.forwardSpeedMps>45.2*1.3);
  assert.ok(point.forwardSpeedMps>baseline.forwardSpeedMps*.95);
  assert.equal(point.directionalThrustGrams,model.resistance(point.forwardSpeedMps,0,10));
  assert.equal(model.resistance(30,5,10),model.force(30,5,8,10,Infinity).effectiveThrustGrams);
  const cycle=model.pilotCycle(point.forwardSpeedMps,0,point.frequencyHz,10,false,256,0,256,point.patternScale);
  assert.ok(cycle.actuatorPowerWatts<=point.requestedPowerWatts*1.01);
});
test('repeated settings use the completed point; nearby throttle edits reuse the direction curve',()=>{
  const first=solve(.5,0,null,1,340);
  const job=model.pilot(.5,0,null,1,340);assert.equal(job.next().done,false);
  assert.equal(job.next().value,first);
  const near=solve(.55,0,null,1,340);
  assert.ok(near.forwardSpeedMps>=first.forwardSpeedMps*.99);
  assert.ok(near.actuatorPowerWatts<=near.requestedPowerWatts);
});
test('low automatic tip limits remain bounded in forward, reverse, climb and descent',()=>{
  for(const [forward,climb]of [[1,0],[-1,0],[0,1],[0,-1]]){
    const point=solve(forward,climb,null,10,50);
    assert.ok(point.peakTipSpeedMps<=50);
    assert.ok(densePeak(point,10)<=50.01,JSON.stringify({forward,climb,peak:densePeak(point,10),point}));
  }
});
