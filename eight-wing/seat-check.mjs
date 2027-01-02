import fs from 'node:fs/promises';
import * as THREE from '../wing-root/vendor/three.module.js';
import { surfaceTree,surfacesIntersect } from './surfaces.js';
globalThis.document={createElement:()=>({width:128,height:128,getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
const {createEightWings}=await import('./assembly.js');
const data=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/airframe.json',import.meta.url)));
const model=createEightWings(data.metadata);
const positions=[];
for(const part of data.parts)for(const i of part.indices)positions.push(...part.positions.slice(i*3,i*3+3));
const body=surfaceTree(new THREE.Float32BufferAttribute(positions,3));
const detailTrees=process.argv.includes('--details')?data.parts.map(p=>({name:p.name,tree:surfaceTree(new THREE.Float32BufferAttribute(p.positions,3),new THREE.Uint32BufferAttribute(p.indices,1))})):[];
const trees=new Map();
function inspect(w){
  const hits=[];
  for(const p of model.compiled.proxies){
    const matrix=new THREE.Matrix4().multiplyMatrices(p.moving?w.fold.matrixWorld:w.pin.matrixWorld,p.matrix);
    if(!body.box.intersectsBox(p.box.clone().applyMatrix4(matrix)))continue;
    if(!trees.has(p.positions))trees.set(p.positions,surfaceTree(p.positions,p.index));
    if(surfacesIntersect(body,trees.get(p.positions),matrix)){
      if(detailTrees.length){for(const part of detailTrees)if(surfacesIntersect(part.tree,trees.get(p.positions),matrix))hits.push(`${p.name} / ${part.name}`);}
      else hits.push(p.name);
    }
  }
  return hits;
}
const results=[];
for(const w of model.wings){
  const hits=inspect(w);results.push({wing:w.mount.name,cant:w.mount.cantDeg,openingRadius:w.mount.openingRadius,seatOffset:w.mount.seatOffset,hits});
  console.log(JSON.stringify(results.at(-1)));
}
await fs.writeFile('/private/tmp/eight-wing-seat-report.json',JSON.stringify(results,null,2));
if(results.some(r=>r.hits.length))process.exitCode=1;
