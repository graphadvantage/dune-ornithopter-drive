import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {tailForces} from '../jet-wing-simulator/jet-wing.js';
import {createTailExhaust} from './tail-exhaust.js';
const data=JSON.parse(fs.readFileSync(new URL('../meshes/eight-wing/airframe.json',import.meta.url))),source=JSON.stringify(data),units=1.410368327828339;
const exhaust=createTailExhaust(data,units),positions=exhaust.mesh.geometry.attributes.position;
assert.equal(exhaust.starts.length,6);
for(const start of exhaust.starts)assert.ok(exhaust.starts.some(other=>Math.abs(other.x+start.x)<1e-7&&Math.abs(other.y-start.y)<1e-7&&other.z===start.z),'Twin nozzle starts are mirrored');
const midpoint=index=>new THREE.Vector3().fromBufferAttribute(positions,index).add(new THREE.Vector3().fromBufferAttribute(positions,index+1)).multiplyScalar(.5);
for(const pitch of [-20,-10,0,10,20])for(const yaw of [-20,-10,0,10,20]){
  const tail=tailForces(pitch,yaw,20),before=JSON.stringify(tail);exhaust.update(tail,{time:0});
  const expected=new THREE.Vector3(-tail.sideKg,-tail.upKg,tail.forwardKg).normalize();
  for(let line=0;line<6;line++)for(let plane=0;plane<2;plane++){
    const first=(line*2+plane)*exhaust.steps*2,last=first+(exhaust.steps-1)*2,a=midpoint(first),b=midpoint(last),direction=b.clone().sub(a).normalize();
    assert.ok(a.distanceTo(exhaust.starts[line])<1e-6,'Emission stays attached to the outlet');
    assert.ok(direction.distanceTo(expected)<1e-6,'Exhaust opposes the modelled tail force in pitch and yaw');
    assert.ok(Math.abs(b.distanceTo(a)*units-3.2)<1e-6);
  }
  const colors=exhaust.mesh.geometry.attributes.color.array,first=colors.slice();exhaust.update(tail,{time:.17});assert.notDeepEqual(colors,first,'Exhaust dashes animate');
  assert.ok(positions.array.every(Number.isFinite));assert.ok(colors.every(value=>Number.isFinite(value)&&value>=0&&value<=1));assert.equal(JSON.stringify(tail),before);
}
exhaust.update(tailForces(),{show:false});assert.equal(exhaust.mesh.visible,false);
exhaust.update(tailForces(),{show:true});assert.equal(exhaust.mesh.visible,true);
assert.equal(JSON.stringify(data),source);
console.log('PASS: six mirrored tail exhaust streams stay attached, follow opposing pitch/yaw forces, animate with wingtip styling and obey Show exhaust; source mesh and flight forces unchanged.');
