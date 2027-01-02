import assert from 'node:assert/strict';
import fs from 'node:fs';
import {withRearSparUnits} from './rear-spar-units.js';
import {withRearLegSplay} from './rear-leg-splay.js';
import {withFrontSlidingBars} from './front-sliding-bars.js';
import {withFrontDiagonalActuators} from './front-diagonal-actuators.js';
import {withFrontAftBraces} from './front-aft-braces.js';
import {withFrontBracketLift} from './front-bracket-lift.js';
import {withZeroReference,zeroPose,readPose} from './pose.js';
import {createLandingGearMotion} from './landing-gear.js';
import {createCargoDropMotion} from './cargo-drop.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const raw=[withRearSparUnits,withRearLegSplay,withFrontSlidingBars,withFrontDiagonalActuators,withFrontAftBraces,withFrontBracketLift].reduce((r,f)=>f(r),read('../eight-wing/catalog/undercarriage.json'));
const report=withZeroReference(raw,read('./poses/zero-base.json'),'ramp-down-base-3');
const flight=read('./poses/flight.json'),cargo=read('./poses/cargo-drop.json'),gear=createLandingGearMotion(report,flight),motion=createCargoDropMotion(report,flight,cargo,gear);
const start={...gear.stowedPose,...Object.fromEntries(Object.entries(readPose(report,JSON.stringify(flight))).filter(([id])=>/^[HA]-/.test(id)))};
const drop=motion.createTransition(start,true);assert.equal(drop.gearDuration,0);assert.deepEqual(drop.at(0),start);
const open=drop.at(drop.duration);assert.equal(motion.isOpen(open),true);
for(const [id,v] of Object.entries(readPose(report,JSON.stringify(cargo))))assert.equal(open[id],v,`Cargo endpoint differs ${id}`);
const close=motion.createTransition(open,false);assert.equal(close.gearDuration,0);assert.deepEqual(close.at(0),open);
for(const transition of [drop,close])for(let t=0;t<=transition.duration;t+=10){
 const p=transition.at(t);
 for(const id of Object.keys(p).filter(id=>/^[FB]-/.test(id)))assert.equal(p[id],start[id],`Cargo operation moved landing gear ${id}`);
 assert.equal(p['A-R01'],0);assert.equal(p['A-L01'],0);
 if(p['H-01']<-13)assert.equal(p['H-02'],130);
}
const closed=close.at(close.duration);assert.deepEqual(closed,start);assert.equal(motion.isOpen(closed),false);
const fromParked=motion.createTransition(zeroPose(report),true);assert.ok(fromParked.gearDuration>0);
assert.deepEqual(fromParked.at(0),zeroPose(report));
for(let t=0;t<fromParked.gearDuration;t+=20){const p=fromParked.at(t);assert.equal(p['H-01'],0);assert.equal(p['H-02'],0);}
assert.deepEqual(fromParked.at(fromParked.duration),open);
console.log('PASS: cargo drop matches exact supplied pose; close returns to flight with hook zero; kick-plate sequencing; gear fixed during cargo ramp motion; parked starts stow both gear pairs first; smooth endpoints.');
