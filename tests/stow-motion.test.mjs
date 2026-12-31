import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {rotate} from './kinematics-harness.mjs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const {pose,sample,format}=vm.runInNewContext(html.slice(html.indexOf('const formatThrustKg ='),html.indexOf('function Widget()'))+'\n({pose:wingStowPose,sample:sampleWingStowPlan,format:formatThrustKg});');
test('stow target is 85 degrees aft with wing above spar and no span adjustment',()=>{
  const rotation={x:pose.pitch,y:pose.sweep,z:0},spar=rotate([1,0,0],rotation),chord=rotate([0,0,1],rotation);
  assert.ok(Math.abs(Math.atan2(spar[2],spar[0])*180/Math.PI-85)<1e-10);
  assert.ok(chord[1]>.96);assert.ok(Math.abs(spar[1])<1e-12);
});
test('three-second stow feathers then folds; unstow unfolds then feathers with smooth stage endpoints',()=>{
  const out={slerpQuaternions(){return this;},identity(){return this;},slerp(){return this;},multiply(){return this;},normalize(){return this;},copy(){return this;}};
  for(const stowing of [true,false]){
    const plan={stowing};
    const start=sample(plan,0,out),middle=sample(plan,1500,out),end=sample(plan,3000,out);
    assert.equal(start.feather,0);assert.equal(start.fold,0);assert.equal(start.done,false);
    assert.equal(end.feather,1);assert.equal(end.fold,1);assert.equal(end.done,true);
    assert.equal(sample(plan,2999,out).done,false);
    if(stowing){assert.equal(middle.feather,1);assert.ok(middle.fold>0&&middle.fold<1);}
    else{assert.equal(middle.feather,0);assert.ok(middle.fold>0&&middle.fold<1);}
  }
});
test('all force labels convert grams to kilograms with exactly one decimal',()=>{
  for(const [grams,label]of [[0,'0.0 kg'],[100,'0.1 kg'],[123456,'123.5 kg'],[1000000,'1000.0 kg']])assert.equal(format(grams),label);
});
