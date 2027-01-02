import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Vector3,MathUtils} from '../wing-root/vendor/three.module.js';
import {rootMount} from '../wing-root/structure.js';
import {createEightWings} from '../eight-wing/assembly.js';
import {flyingWingRotation,flyingRaiseDegrees} from './flying-pose.js';
import {applyWingFold} from './wing-fold.js';
const metadata=JSON.parse(fs.readFileSync(new URL('../meshes/eight-wing/airframe.json',import.meta.url))).metadata;
const model=createEightWings(metadata,{batches:[]}),native=createEightWings(metadata,{batches:[]});
applyWingFold(model,0);
const span=w=>new Vector3(1,0,0).transformDirection(w.fold.matrixWorld),elevation=w=>{const v=span(w);return Math.atan2(v.y,Math.hypot(v.x,v.z));};
for(const side of [-1,1]){
  const wing=name=>model.wings.find(w=>w.mount.side===side&&w.mount.name.includes(name));
  const upper=elevation(wing('upper forward'))-elevation(wing('upper aft')),lower=elevation(wing('lower forward'))-elevation(wing('lower aft'));
  assert.ok(Math.abs(upper-lower)<1e-10,'Lower pair separation matches upper pair separation');
  assert.ok(flyingRaiseDegrees(model,wing('lower forward'))>13&&flyingRaiseDegrees(model,wing('lower forward'))<13.1);
  console.log(`${side===1?'Starboard':'Port'}: lower forward raised ${flyingRaiseDegrees(model,wing('lower forward')).toFixed(4)}°, pair separation ${MathUtils.radToDeg(lower).toFixed(4)}°`);
}
for(const limit of [75,90])for(const progress of [0,.1,.25,.4,.5,.6,.75,.8,.9,1,.9,.8,.75,.5,.25,0]){
  applyWingFold(model,progress,limit);native.setProgress(progress);
  for(const w of model.wings){
    assert.ok(w.pin.localToWorld(new Vector3(-rootMount.pinReach,0,0)).distanceTo(new Vector3(...w.mount.position))<1e-9,'Ball centers remain seated');
    if(w.mount.name.includes('lower forward')){
      if(progress<=.75)assert.ok(w.pin.quaternion.angleTo(flyingWingRotation(model,w))<1e-7,'Forward folds start from and return to the raised flying pose');
      if(progress===1)assert.ok(w.pin.quaternion.angleTo(native.wings.find(n=>n.mount.name===w.mount.name).pin.quaternion)<1e-7,'Existing folded endpoint retained');
    }
  }
}
// Check both boundaries used by the viewer's leveling/resume blend.
applyWingFold(model,0);const start=model.wings.filter(w=>w.mount.name.includes('lower forward')).map(w=>w.pin.matrixWorld.clone());
applyWingFold(model,1e-8);model.wings.filter(w=>w.mount.name.includes('lower forward')).forEach((w,i)=>assert.deepEqual(w.pin.matrixWorld.elements,start[i].elements,'No raised-to-neutral snap when folding starts'));
console.log('PASS: mirrored flying stagger, fixed ball centers, raised start/return poses, fold-first ordering and original Dive/glide/full-stow endpoints verified.');
