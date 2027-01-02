import assert from 'node:assert/strict';
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withFrontSlidingBars} from './front-sliding-bars.js';
import {withFrontDiagonalActuators} from './front-diagonal-actuators.js';
import {withFrontAftBraces} from './front-aft-braces.js';
import {withFrontBracketLift} from './front-bracket-lift.js';
import {withZeroReference,zeroPose,readPose} from './pose.js';
import {createLandingGearMotion,frontPlanAlignment} from './landing-gear.js';
import {createFrontActuatorGuides} from './front-actuator-guides.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const raw=[withRearSparUnits,withRearLegSplay,withFrontSlidingBars,withFrontDiagonalActuators,withFrontAftBraces,withFrontBracketLift].reduce((r,f)=>f(r),read('../eight-wing/catalog/undercarriage.json'));
const report=withZeroReference(raw,read('./poses/zero-base.json'),'ramp-down-base-3'),flight=read('./poses/flight.json'),motion=createLandingGearMotion(report,flight);
assert.equal(motion.stowedPose['F-R10'],14);
console.log('Plan alignment',frontPlanAlignment(report,motion.stowedPose));
for(const link of frontPlanAlignment(report,motion.stowedPose)){if(link.side==='R')assert.ok(Math.abs(link.crossTrackM)<.000002);else assert.ok(Math.abs(link.crossTrackM)<.002);}
const start={...zeroPose(report),'H-01':-20,'H-02':130,'A-R03':20};
const stow=motion.createTransition(start,true),unstow=motion.createTransition(stow.at(stow.duration),false);
const manualFlight=readPose(report,JSON.stringify(flight));
const fromManual=motion.createTransition(manualFlight,false);
assert.deepEqual(fromManual.at(0),manualFlight,'Starting animation changed the manual flight pose');
const started=performance.now();let maxStep=0;
for(const [transition,initial] of [[stow,start],[unstow,stow.at(stow.duration)]]){
 let previous=transition.at(0),slide=initial['F-R01'];
 for(let ms=0;ms<=transition.duration;ms+=10){
  const p=transition.at(ms);
  for(const v of Object.values(p))assert.ok(Number.isFinite(v));
  for(const id of Object.keys(p).filter(id=>/^[HA]-/.test(id)))assert.equal(p[id],transition.at(0)[id]);
  if(transition.stow&&p['F-R10']>.001){assert.equal(p['F-R01'],.45);assert.ok(p['F-R02']<=-90);}
  if(!transition.stow&&p['F-R01']<slide-.00001)assert.equal(p['F-R10'],0);
  for(const id of ['F-R06','F-R08'])maxStep=Math.max(maxStep,Math.abs(p[id]-previous[id]));
  previous=p;slide=p['F-R01'];
 }
}
assert.ok(maxStep<1,`Actuator guide branch jump ${maxStep} degrees/10ms`);
const raised=stow.at(stow.duration),down=unstow.at(unstow.duration);
for(const id of Object.keys(raised).filter(id=>/^[FB]-/.test(id)))assert.equal(raised[id],motion.stowedPose[id]);
for(const id of Object.keys(down).filter(id=>/^[FB]-/.test(id)))assert.equal(down[id],0);
assert.equal(motion.isStowed(raised),true);assert.equal(motion.isStowed(down),false);
assert.deepEqual(readPose(report,JSON.stringify({...flight,joints:Object.fromEntries(Object.entries(raised).map(([id,value])=>[id,{value}]))})),raised);
console.log('Guide fit',createFrontActuatorGuides(report).solve(motion.stowedPose).measurements);
console.log(`PASS: full stow/unstow, pre-lift aft/−90° preparation, lift zero before forward slide, 14° stowed lift, parked endpoint, ramp independence, smooth guides (max ${maxStep.toFixed(3)}°/10ms), JSON. ${(performance.now()-started).toFixed(1)} ms verification.`);

for(const transition of [stow,unstow]){
 const initial=transition.at(0),end=transition.at(transition.duration);
 for(const fraction of [.25,.5,.75]){
  const p=transition.at(transition.duration*fraction),t=fraction,blend=t*t*t*(t*(t*6-15)+10);
  for(const id of Object.keys(p).filter(id=>id.startsWith('B-'))){
   const expected=initial[id]+(end[id]-initial[id])*blend;
   assert.ok(Math.abs(p[id]-expected)<.000051,`Rear joint no longer follows prior simultaneous transition: ${id}`);
  }
 }
}
console.log('PASS: restored prior simultaneous eased rear transition in both directions.');
