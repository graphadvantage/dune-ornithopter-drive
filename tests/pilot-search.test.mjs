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
    assert.ok(point.frequencyHz>=.5&&point.frequencyHz<=60&&point.validated);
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
test('the blade never whips over within one displayed frame, including during recovery',()=>{
  for(const [length,most]of [[1,55],[10,20]])for(const [forward,climb]of [[0,0],[.1,0],[1,0],[0,1],[0,-.5],[0,-.9]]){
    const point=solve(forward,climb,null,length,340),frame=(.45+(point.frequencyHz-2)/28*1.8)/60*2*Math.PI;
    for(let i=0;i<500;i++){const phase=i/500*2*Math.PI,turn=pose(point,length,phase+frame).pitchRad-pose(point,length,phase).pitchRad;
      assert.ok(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))*180/Math.PI<most,JSON.stringify({length,forward,climb,phase,turn}));}
  }
});
test('dragging wing length keeps the wing flapping inside its solved tip speed',()=>{
  for(const [forward,climb]of [[1,0],[.5,0],[0,0],[0,-1]])for(const [start,step,least]of [[10,-.1,.7],[1,.1,.3]]){
    const solved=solve(forward,climb,null,start,340),limit=densePeak(solved,start);let flight=solved,length=start;
    for(let i=0;i<12;i++){const next=length+step;flight=model.resize(flight,length,next);length=next;}
    assert.ok(flight.patternScale>least*solved.patternScale,JSON.stringify({forward,climb,start,flight}));
    assert.ok(densePeak(flight,length)<=limit*1.01);
  }
});
// Last: it fills the shared cache with placeholder points.
test('page-side solution cache stays bounded when the worker keeps sending results',()=>{
  const base=finish(model.pilot(0,0,null,1,340));
  for(let i=0;i<60;i++)assert.ok(model.restoreCache({schema:3,solutions:[[JSON.stringify([0,0,null,1+i/10,340]),{...base}]]}));
  assert.equal(model.solutionCount(),32);
  // Out-of-range assistance in stored results is rejected, not displayed.
  for(const [i,bad] of [{jatoKg:9999},{jatoKg:undefined},{jetTiltDeg:120},{loadFraction:2}].entries())
    model.restoreCache({schema:3,solutions:[[JSON.stringify([0,0,null,8+i/10,333]),{...base,...bad}]]});
  assert.ok(!model.exportCache().solutions.some(([key])=>JSON.parse(key)[4]===333));
});
