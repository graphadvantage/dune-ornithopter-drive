import assert from 'node:assert/strict';
import test from 'node:test';
import {model,rotate} from './kinematics-harness.mjs';
const finish=job=>{let step,count=0;while(!(step=job.next()).done)assert.ok(++count<100000);return step.value;};
const solve=(...inputs)=>finish(model.pilot(...inputs));
const pose=(point,length,phase)=>model.kinematics(phase,point.bladeAngleDeg,point.forwardSpeedMps,point.climbSpeedMps,point.frequencyHz,length,point.patternScale);
function densePeak(point,length){
  let peak=0;const h=.002,factor=2*Math.PI*point.frequencyHz/(2*h*3.25),radius=1.3+3.25*length;
  const tip=phase=>{const k=pose(point,length,phase);return rotate([radius,k.tipBendY,k.tipSweepZ],k.quat);};
  for(let i=0;i<2048;i++){
    const phase=(i+.37)/2048*2*Math.PI,before=tip(phase-h),after=tip(phase+h);
    peak=Math.max(peak,Math.hypot((after[0]-before[0])*factor,(after[1]-before[1])*factor+point.climbSpeedMps,(after[2]-before[2])*factor-point.forwardSpeedMps));
  }
  return peak;
}
const speed=p=>Math.hypot(p.forwardSpeedMps,p.climbSpeedMps);
test('solve history cannot materially change a setting',()=>{
  const cold=speed(finish(model.pilot(0,-1,null,1,340)));
  finish(model.pilot(0,-.05,null,1,340));finish(model.pilot(0,-.4,null,1,340));
  const warm=speed(finish(model.pilot(0,-.99,null,1,340)));
  assert.ok(Math.abs(warm/cold-1)<.03,`${cold} vs ${warm}`);
});
test('automatic points respect the wingtip limit on a denser independent phase grid',()=>{
  for(const length of [1,5,10])for(const limit of [340,150])for(const [forward,climb]of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1]]){
    const point=solve(forward,climb,null,length,limit);
    assert.ok(point.frequencyHz>=2&&point.frequencyHz<=60&&point.validated);
    assert.ok(point.peakTipSpeedMps<=limit);
    assert.ok(densePeak(point,length)<=limit,JSON.stringify({length,limit,forward,climb,point}));
    if(forward)assert.equal(Math.sign(point.forwardSpeedMps),Math.sign(forward));
    if(climb)assert.equal(Math.sign(point.climbSpeedMps),Math.sign(climb));
  }
});
test('the blade turns smoothly through every automatic stroke, without snapping at lift onset',()=>{
  for(const length of [1,3,10])for(const [forward,climb]of [[0,0],[0,1],[0,-.5],[0,-1],[.2,.8],[.2,0],[1,0]]){
    const point=solve(forward,climb,null,length,340),n=4096;let last=pose(point,length,0).pitchRad,most=0;
    for(let i=1;i<=n;i++){const pitch=pose(point,length,i/n*2*Math.PI).pitchRad,turn=pitch-last;
      most=Math.max(most,Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn))));last=pitch;}
    assert.ok(most*180/Math.PI<6,JSON.stringify({length,forward,climb,most:most*180/Math.PI}));
  }
});
// Last: it fills the shared cache with placeholder points.
test('page-side solution cache stays bounded when the worker keeps sending results',()=>{
  const base=finish(model.pilot(0,0,null,1,340));
  for(let i=0;i<60;i++)assert.ok(model.restoreCache({schema:3,solutions:[[JSON.stringify([0,0,null,1+i/10,340]),{...base}]]}));
  assert.equal(model.solutionCount(),32);
});
