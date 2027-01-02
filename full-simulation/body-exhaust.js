import * as THREE from '../wing-root/vendor/three.module.js';
import {connectedComponents} from '../undercarriage/mesh-components.js';
import {jetCraft} from '../jet-wing-simulator/jet-wing.js';
import {createTailExhaust} from './tail-exhaust.js';

// The authored underslung nacelles are two distinct Fuz components. Retain
// their measured rear outlet locations rather than using the sloping boom axis.
export function bodyEmitters(data){
  const hull=data.parts.find(part=>part.name==='Fuz'&&part.material==='fuz'),groups=connectedComponents(hull);
  return [9423,9615].flatMap(firstVertex=>{
    const component=groups.find(group=>Math.min(...group.ids)===firstVertex);
    if(!component)throw new Error('Body-jet nacelle mesh changed; re-survey the outlet positions.');
    const points=component.ids.map(id=>new THREE.Vector3(...hull.positions.slice(id*3,id*3+3))),aft=Math.max(...points.map(p=>p.z));
    const face=new THREE.Box3().setFromPoints(points.filter(p=>p.z>=aft-.01)),center=face.getCenter(new THREE.Vector3()),size=face.getSize(new THREE.Vector3());
    return [-1,0,1].map(lane=>new THREE.Vector3(center.x+lane*size.x*.18,face.min.y+size.y*.7-Math.sign(center.x)*lane*size.y*.18,aft+.015));
  });
}
export function createBodyExhaust(data,units){
  const traces=createTailExhaust(data,units,{starts:bodyEmitters(data),name:'Underslung body nacelle exhaust',referenceKg:jetCraft.weightKg,reachM:6});
  return {...traces,update(point,options){
    // Fixed straight aft, +Z in aircraft coordinates. Magnitude controls the
    // visual strength, but neither boom slope nor reference jet tilt turns it.
    traces.update({sideKg:0,upKg:0,forwardKg:point.bodyJetKg},options);
  }};
}
