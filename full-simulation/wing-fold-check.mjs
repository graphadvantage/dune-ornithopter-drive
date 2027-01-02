import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Vector3} from '../wing-root/vendor/three.module.js';
import {rootMount} from '../wing-root/structure.js';
import {createEightWings} from '../eight-wing/assembly.js';
import {applyWingFold,DIVE_GLIDE_DEGREES} from './wing-fold.js';
const metadata=JSON.parse(fs.readFileSync(new URL('../meshes/eight-wing/airframe.json',import.meta.url))).metadata;
assert.equal(DIVE_GLIDE_DEGREES,75);
const native=createEightWings(metadata,{batches:[]}),adapted=createEightWings(metadata,{batches:[]});
for(const limit of [90,DIVE_GLIDE_DEGREES,72,85,DIVE_GLIDE_DEGREES,90])for(const progress of [0,.1,.25,.4,.5,.6,.75,.9,1,.9,.75,.5,.25,0]){
  native.setProgress(progress);applyWingFold(adapted,progress,limit);
  for(let i=0;i<8;i++){
    const a=native.wings[i],b=adapted.wings[i];
    assert.ok(Math.abs(b.pose.foldDeg-a.pose.foldDeg*limit/90)<1e-12);
    if(!(b.mount.name.includes('lower forward')&&progress<1)&&(limit===90||progress<=.25||!b.mount.name.includes('upper aft')))assert.deepEqual(b.pin.matrixWorld.elements,a.pin.matrixWorld.elements,'All other pairs and full-stow rotations are preserved');
    const center=b.pin.localToWorld(new Vector3(-rootMount.pinReach,0,0));assert.ok(center.distanceTo(new Vector3(...b.mount.position))<1e-9,'Ball center stays seated');
    if(limit===DIVE_GLIDE_DEGREES&&progress===1&&b.mount.name.includes('upper aft')){
      const lower=adapted.wings.find(w=>w.mount.side===b.mount.side&&w.mount.name.includes('lower forward'));
      assert.ok(new Vector3(1,0,0).transformDirection(b.fold.matrixWorld).distanceTo(new Vector3(1,0,0).transformDirection(lower.fold.matrixWorld))<1e-10,'Upper aft span is parallel to lower forward');
      assert.ok(b.pose.diveLiftDeg>5&&b.pose.diveLiftDeg<6,'Only a small upward adjustment is needed');
      assert.ok(new Vector3(1,0,0).transformDirection(b.fold.matrixWorld).y>new Vector3(1,0,0).transformDirection(a.fold.matrixWorld).y,'Upper aft wing lifts');
    }
    if(limit===90&&(!b.mount.name.includes('lower forward')||progress===1))assert.deepEqual(b.fold.matrixWorld.elements,a.fold.matrixWorld.elements,'Full stow endpoint and other full-stow pairs are unchanged');
    if(progress===1)assert.ok(Math.abs(b.fold.rotation.y+limit*Math.PI/180)<1e-12,'All eight folding joints reach the chosen angle');
  }
}
console.log('PASS: all eight joints reach 75° for dive/glide and 90° for full stow; upper aft spans lift about 5.6° to parallel lower forward; seated ball centers and full-stow endpoints remain unchanged.');

applyWingFold(adapted,1,DIVE_GLIDE_DEGREES);
const settled=new Map(adapted.wings.filter(w=>w.mount.name.includes('upper aft')).map(w=>[w.mount.name,w.pin.matrixWorld.clone()]));
for(const progress of [.5,.55,.625,.75,.9,1,.9,.75,.5]){
  applyWingFold(adapted,progress,DIVE_GLIDE_DEGREES);
  for(const wing of adapted.wings.filter(w=>w.mount.name.includes('upper aft')))assert.deepEqual(wing.pin.matrixWorld.elements,settled.get(wing.mount.name).elements,'Upper aft pair reaches its final pose in its own settling stage and never readjusts later');
}
console.log('PASS: upper aft pair holds the approved final alignment from progress 0.5 onward in both directions; no secondary adjustment.');
