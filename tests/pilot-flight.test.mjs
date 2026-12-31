import assert from 'node:assert/strict';
import test from 'node:test';
import {model,rotate} from './kinematics-harness.mjs';
function solve(...inputs){const job=model.pilot(...inputs);let step,count=0;while(!(step=job.next()).done){assert.ok(++count<1000);}return step.value;}
function densePeak(point,length){
  let peak=0;const h=.002,factor=2*Math.PI*point.frequencyHz/(2*h*3.25),radius=1.3+3.25*length;
  for(let i=0;i<1024;i++){
    const phase=i/1024*2*Math.PI;
    const a=model.kinematics(phase-h,22,point.forwardSpeedMps,point.climbSpeedMps,point.frequencyHz,length,Infinity);
    const before=rotate([radius,a.tipBendY,a.tipSweepZ],a.quat);
    const b=model.kinematics(phase+h,22,point.forwardSpeedMps,point.climbSpeedMps,point.frequencyHz,length,Infinity);
    const after=rotate([radius,b.tipBendY,b.tipSweepZ],b.quat);
    peak=Math.max(peak,Math.hypot((after[0]-before[0])*factor,(after[1]-before[1])*factor+point.climbSpeedMps,(after[2]-before[2])*factor-point.forwardSpeedMps));
  }
  return peak;
}
test('neutral pilots retain the existing 8 Hz hover; small linear power demands change frequency and produce computed speeds',()=>{
  const hover=solve(0,0,null,1,340);assert.equal(hover.frequencyHz,8);assert.equal(hover.forwardSpeedMps,0);assert.equal(hover.climbSpeedMps,0);
  const low=solve(.01,0,null,1,340),more=solve(.05,0,null,1,340);
  assert.ok(low.frequencyHz>8&&more.frequencyHz>low.frequencyHz);
  assert.ok(low.forwardSpeedMps>0&&more.forwardSpeedMps>low.forwardSpeedMps);
  assert.equal(more.climbSpeedMps,0);
});
test('automatic operating points respect the wingtip cap on a denser independent phase grid across lengths and pilot directions',()=>{
  for(const length of [1,5,10])for(const [forward,climb]of [[1,0],[-1,0],[0,1],[0,-1],[1,1]]){
    const point=solve(forward,climb,null,length,340);
    assert.ok(point.frequencyHz>=0&&point.frequencyHz<=60);
    assert.ok(point.peakTipSpeedMps<=340);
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
