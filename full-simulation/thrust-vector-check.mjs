import assert from 'node:assert/strict';
import {solveJetWing,jetCraft,tailForces} from '../jet-wing-simulator/jet-wing.js';
import {totalJetThrust,thrustOnAir} from './thrust-vector.js';
const hover=totalJetThrust(solveJetWing(0,0));
assert.ok(Math.abs(hover.x)<1e-9&&Math.abs(hover.z)<1e-8);
assert.ok(Math.abs(hover.y-jetCraft.weightKg)<1e-8,'Hover thrust supports weight, not zero net acceleration');
assert.ok(totalJetThrust(solveJetWing(1,0)).z<0,'Forward thrust is -Z');
assert.ok(totalJetThrust(solveJetWing(-1,0)).z>0,'Reverse thrust is +Z');
assert.ok(totalJetThrust(solveJetWing(0,1)).y>hover.y,'Climb increases upward thrust');
assert.ok(totalJetThrust(solveJetWing(0,-1)).y<hover.y,'Descent reduces upward thrust');
for(const forward of [-1,0,1])for(const climb of [-1,0,1])for(const tailYawDeg of [-30,0,30]){
  const point=solveJetWing(forward,climb,{tailPitchDeg:20,tailYawDeg}),before=JSON.stringify(point),force=totalJetThrust(point);
  assert.ok(force.toArray().every(Number.isFinite));assert.equal(force.x,point.tail.sideKg);
  assert.ok(force.length()<=point.engineThrustKg+1e-8,'Resultant is not a scalar sum of differently directed engines');
  const closed=totalJetThrust(point,{tipJetsActive:false});
  assert.ok(Math.abs(force.y-closed.y-point.tipLiftTotalKg)<1e-8);
  assert.ok(Math.abs(force.z-closed.z+point.tipThrustTotalKg)<1e-8,'Closed vents are omitted without retrimming or modifying the solver');
  for(const tipJetsActive of [true,false]){
    const onCraft=totalJetThrust(point,{tipJetsActive}),onAir=thrustOnAir(point,{tipJetsActive});
    assert.ok(onAir.clone().add(onCraft).length()<1e-10,'Displayed reaction is opposite aircraft thrust in all three dimensions');
  }
  assert.equal(JSON.stringify(point),before,'Displaying the vector never changes the flight model');
}
const zero={bodyJetKg:0,jetTiltDeg:0,bodyLiftKg:0,tipLiftTotalKg:0,tipThrustTotalKg:0,tail:{forwardKg:0,upKg:0,sideKg:0}};
assert.equal(totalJetThrust(zero).length(),0);
const tailOnly={...zero,tail:tailForces(30,-20)};
assert.equal(totalJetThrust(tailOnly).x,tailOnly.tail.sideKg);assert.equal(totalJetThrust(tailOnly).y,tailOnly.tail.upKg);assert.equal(totalJetThrust(tailOnly).z,-tailOnly.tail.forwardKg);
console.log('PASS: 3D thrust resultant sums body, wingtip and tail components with correct hover/forward/reverse/climb/descent signs; closed jets, tail vectoring, zero and solver immutability verified.');

assert.ok(thrustOnAir(solveJetWing(1,0)).z>0,'Displayed forward-flight reaction points aft');
assert.ok(thrustOnAir(solveJetWing(-1,0)).z<0,'Displayed reverse-flight reaction points forward');
assert.ok(thrustOnAir(solveJetWing(0,0)).y<0,'Displayed hover reaction points down');
console.log('PASS: displayed arrow and XYZ components follow the project reaction-on-air convention, not the aircraft-side thrust direction.');
