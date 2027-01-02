import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../wing-root/vendor/three.module.js';
import {createBodyExhaust} from './body-exhaust.js';
const data=JSON.parse(fs.readFileSync(new URL('../meshes/eight-wing/airframe.json',import.meta.url))),before=JSON.stringify(data),units=1.410368327828339;
const exhaust=createBodyExhaust(data,units),positions=exhaust.mesh.geometry.attributes.position,colors=exhaust.mesh.geometry.attributes.color;
assert.equal(exhaust.starts.length,6);
for(const offset of [0,3])assert.equal(new Set(exhaust.starts.slice(offset,offset+3).map(p=>p.y.toFixed(7))).size,3,'Each nacelle has three vertically staggered streams');
for(const p of exhaust.starts){assert.ok(Math.abs(p.x)>.1&&Math.abs(p.x)<.3&&p.y>.1&&p.y<.25&&p.z>5.6&&p.z<5.7,'Starts stay on the measured underslung nacelle outlets, not the rear tail nozzles');}
const midpoint=index=>new THREE.Vector3().fromBufferAttribute(positions,index).add(new THREE.Vector3().fromBufferAttribute(positions,index+1)).multiplyScalar(.5);
let lowLength;
for(const bodyJetKg of [100,8500,15000]){
  for(const jetTiltDeg of [-90,-30,0,30,90]){
    exhaust.update({bodyJetKg,jetTiltDeg},{time:0});assert.ok(exhaust.mesh.visible);
    for(let line=0;line<6;line++)for(let plane=0;plane<2;plane++){
      const first=(line*2+plane)*exhaust.steps*2,last=first+(exhaust.steps-1)*2,a=midpoint(first),b=midpoint(last);
      assert.ok(a.distanceTo(exhaust.starts[line])<1e-6,'Streams stay attached');
      assert.ok(Math.abs(b.x-a.x)<1e-7&&Math.abs(b.y-a.y)<1e-7&&b.z>a.z,'Body exhaust points straight aft, independently of boom slope or reference tilt');
      const length=b.distanceTo(a)*units;if(bodyJetKg===100)lowLength=length;else assert.ok(length>lowLength&&Math.abs(length-6)<1e-6,'Trace strength follows body-jet magnitude');
    }
  }
}
const old=colors.array.slice();exhaust.update({bodyJetKg:15000},{time:.17});assert.notDeepEqual(colors.array,old,'Body-jet dashes animate');
assert.ok(positions.array.every(Number.isFinite));assert.ok(colors.array.every(value=>Number.isFinite(value)&&value>=0&&value<=1));
exhaust.update({bodyJetKg:0});assert.equal(exhaust.mesh.visible,false,'Idle jets hidden');
exhaust.update({bodyJetKg:8500},{show:false});assert.equal(exhaust.mesh.visible,false,'Show exhaust applies to body jets');
assert.equal(JSON.stringify(data),before);
console.log('PASS: body jets originate at both measured underside nacelle vents and point straight aft at every reference tilt; strength, animation, visibility and unchanged source geometry verified.');
