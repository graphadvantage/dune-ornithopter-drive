import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {createAircraft,buildReport} from './aircraft.js';
import {createWingFlight,wingSample,jet} from './wing-flight.js';
import {createPoseRig,zeroPose} from '../undercarriage/pose.js';
import {wingStowPose} from '../eight-wing/stow-path.js';
globalThis.document={createElement:()=>({getContext:()=>({measureText:t=>({width:t.length*18}),fillText(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
const read=path=>JSON.parse(fs.readFileSync(new URL(path,import.meta.url))),data=read('../meshes/eight-wing/airframe.json'),before=JSON.stringify(data),reference=read('../meshes/eight-wing/authored-wing.json');
reference.materials={};for(const name of ['int','fuz','glass'])reference.materials[name]=new THREE.MeshStandardMaterial({map:new THREE.Texture()});
const catalog=read('../eight-wing/catalog/undercarriage.json'),baseline=read('../undercarriage/poses/zero-base.json'),flightPose=read('../undercarriage/poses/flight.json'),cargo=read('../undercarriage/poses/cargo-drop.json');
const aircraft=createAircraft(data,reference,catalog,baseline,flightPose,cargo),flight=createWingFlight(aircraft),independent=createPoseRig(buildReport(catalog,data,baseline));
assert.equal(aircraft.wing.assembly.wings.length,8);assert.equal(aircraft.calibration.airframeLengthM,22.86);assert.ok(Math.abs(aircraft.report.frame.metresPerLocalUnit-aircraft.calibration.metresPerUnit)<1e-7);
for(const wing of aircraft.wing.assembly.wings)assert.equal(wing.vents.length,2,'Each WR-02 retains both animated vents');
// Each original transition is applied without remapping its times or values.
for(const transition of [aircraft.gearMotion.createTransition(zeroPose(aircraft.report),true),aircraft.gearMotion.createTransition(aircraft.gearMotion.stowedPose,false),aircraft.rampMotion.createTransition(zeroPose(aircraft.report),false),aircraft.cargoMotion.createTransition(zeroPose(aircraft.report),true)]){
  for(let t=0;t<=transition.duration;t+=100){const pose=transition.at(t);aircraft.gear.rig.apply(pose);independent.apply(pose);
    for(const [id,node] of independent.nodes){const actual=aircraft.gear.rig.nodes.get(id),parentInverse=aircraft.group.matrixWorld.clone().invert();const local=new THREE.Matrix4().multiplyMatrices(parentInverse,actual.matrixWorld);
      node.matrixWorld.elements.forEach((value,i)=>assert.ok(Math.abs(value-local.elements[i])<1e-10,`Preserved transition frame ${id}`));}
  }
}
for(const [forward,climb] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]){
  const point=jet.solveJetWing(forward,climb);flight.setPoint(point);
  for(const phase of [0,.5,1,2,3,4,5,6]){
    const state=flight.update(phase),sample=wingSample(point,phase,flight.radiusM);assert.ok(Number.isFinite(state.tipSpeedMps));
    for(const wing of aircraft.wing.assembly.wings){const base=flight.flights.find(f=>f.wing===wing).baseRotation;assert.ok(wing.pin.quaternion.angleTo(base.clone().multiply(sample.quaternion))<1e-7);assert.ok(wing.pin.matrixWorld.elements.every(Number.isFinite));assert.equal(wing.vents[0].rotation.x,state.ventRad);}
    if(phase===0)for(const f of flight.flights){const traceTip=f.trace.geometry.parameters.path.points[0].clone().applyMatrix4(f.trace.matrixWorld);assert.ok(traceTip.distanceTo(f.marker.getWorldPosition(new THREE.Vector3()))<1e-8,'Raised sweep trace and wingtip marker stay aligned');}
    const wings=aircraft.wing.assembly.wings;for(let i=0;i<8;i+=2){const a=wings[i].pin.getWorldPosition(new THREE.Vector3()),b=wings[i+1].pin.getWorldPosition(new THREE.Vector3());assert.ok(Math.abs(a.x+b.x)<1e-8&&Math.abs(a.y-b.y)<1e-8&&Math.abs(a.z-b.z)<1e-8,'Mirrored flight geometry');}
  }
  for(const progress of [.01,.25,.5,.75,1,.75,.5,.25,0]){
    flight.update(1,{progress,motionScale:0});for(const wing of aircraft.wing.assembly.wings){const expected=wingStowPose(progress,wing.mount);if(!wing.mount.name.includes('lower forward')||progress===1)assert.deepEqual(wing.pose, {...expected,ballDeg:-expected.rotationDeg.z,yawDeg:expected.rotationDeg.y,manual:false});assert.ok(Math.abs(wing.fold.rotation.y+expected.foldDeg*Math.PI/180)<1e-12);}
  }
}
assert.equal(JSON.stringify(data),before,'Imported licensed mesh source unchanged');
console.log('PASS: one 22.86 m aircraft, eight mirrored WR-02 wings and 16 animated vents; jet reference strokes, full original gear/ramp/cargo transforms and wing stow sequence preserved; finite samples in forward/reverse/climb/descent; source mesh unchanged.');
