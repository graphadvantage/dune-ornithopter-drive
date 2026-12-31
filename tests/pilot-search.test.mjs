import assert from 'node:assert/strict';
import test from 'node:test';
import {model} from './kinematics-harness.mjs';
const finish=job=>{let step,count=0;while(!(step=job.next()).done)assert.ok(++count<100000);return step.value;};
const speed=p=>Math.hypot(p.forwardSpeedMps,p.climbSpeedMps);
test('cold 1 m descent finds the fast feasible stroke although smaller sweeps can raise peak tip speed',()=>{
  // Regression: a monotonic shrink loop returned 4.15 m/s at 58 Hz x0.41.
  const peak=scale=>finish(model.operatingPoint(0,-1,1,1,58,scale,false)).peakTipSpeedMps;
  assert.ok(peak(.9)>peak(.95)+40,'model precondition: peak tip speed is not monotonic in sweep');
  const cold=finish(model.pilot(0,-1,null,1,340));
  assert.ok(-cold.climbSpeedMps>18.5,JSON.stringify(cold));
  assert.ok(cold.peakTipSpeedMps<=340&&cold.actuatorPowerWatts<=cold.requestedPowerWatts);
});
test('solve history cannot materially change a setting',()=>{
  const cold=speed(finish(model.pilot(0,-1,null,1,340)));
  finish(model.pilot(0,-.05,null,1,340));finish(model.pilot(0,-.4,null,1,340));
  const warm=speed(finish(model.pilot(0,-.99,null,1,340)));
  assert.ok(Math.abs(warm/cold-1)<.03,`${cold} vs ${warm}`);
});
test('long wings under a low tip limit use the fast equilibrium, not a near-stationary one',()=>{
  // Regression: 10 m at a 100 m/s limit reported 0.01 m/s.
  const point=finish(model.pilot(1,0,null,10,100));
  assert.ok(point.forwardSpeedMps>9,JSON.stringify(point));assert.ok(point.peakTipSpeedMps<=100);
});
test('page-side solution cache stays bounded when the worker keeps sending results',()=>{
  const base=finish(model.pilot(0,0,null,1,340));
  for(let i=0;i<60;i++)assert.ok(model.restoreCurves({schema:1,solutions:[[JSON.stringify([0,0,null,1+i/10,340]),{...base}]]}));
  assert.ok(model.solutionCount()<=32);
});
