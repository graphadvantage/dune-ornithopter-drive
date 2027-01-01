import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from '../wing-root/vendor/three.module.js';
import {createEightWings} from './assembly.js';
import {rootMount} from '../wing-root/structure.js';
import {wingStowPose,stowPreset} from './stow-path.js';
const zero={x:0,y:0,z:0},expected={
 'lower forward':{x:-1.3,y:-2.9,z:11.5},'lower aft':{x:1,y:-2.8,z:-31.8},
 'upper forward':{x:-1.5,y:-3.4,z:-3.9},'upper aft':{x:1.6,y:-1.8,z:-21.6}};
assert.deepEqual(stowPreset.pairs,expected,'Exact user-supplied signed angles');
for(const [name,target]of Object.entries(expected)){
 const m={name},aft=name.includes('aft');
 assert.deepEqual(wingStowPose(0,m).rotationDeg,zero);assert.equal(wingStowPose(0,m).foldDeg,0);
 assert.deepEqual(wingStowPose(1,m).rotationDeg,target);assert.equal(wingStowPose(1,m).foldDeg,90);
 for(let i=0;i<=400;i++){
  const p=i/400,pose=wingStowPose(p,m);
  if(aft&&p<=.25)assert.deepEqual(pose.rotationDeg,zero,'Aft balls neutral before their joints open on unstow');
  if(!aft&&p<=.5){assert.equal(pose.foldDeg,0);assert.deepEqual(pose.rotationDeg,zero,'Forward wings fully open before aft balls pivot on unstow');}
  if(aft&&p>=.5)assert.deepEqual(pose.rotationDeg,target,'Aft wings hold while forward wings operate');
  if(!aft&&p<=.75)assert.deepEqual(pose.rotationDeg,zero,'Forward joints fold before their balls pivot');
  if(pose.foldDeg<90)assert.deepEqual(pose.rotationDeg,zero,'Every opening joint has a neutral ball');
 }
}
const {metadata}=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/airframe.json',import.meta.url))),model=createEightWings(metadata,{batches:[]});
for(const p of [0,.125,.25,.375,.5,.625,.75,.875,1]){
 model.setProgress(p);
 for(const w of model.wings){const centre=w.pin.localToWorld(new THREE.Vector3(-rootMount.pinReach,0,0));assert.ok(centre.distanceTo(new THREE.Vector3(...w.mount.position))<1e-9,'Ball centres remain fixed throughout the four stages');}
}
console.log('Exact preset, aft-first stow, forward-first unstow, neutral-before-opening and fixed centres verified.');
