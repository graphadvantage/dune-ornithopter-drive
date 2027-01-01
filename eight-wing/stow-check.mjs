import fs from 'node:fs/promises';
import * as T from '../wing-root/vendor/three.module.js';
import {surfaceTree,surfacesIntersect} from './surfaces.js';
globalThis.document={createElement:()=>({getContext:()=>({measureText:t=>({width:t.length*18}),fillText(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}})})};
const {compileWing,createEightWings}=await import('./assembly.js');
const {createComparison}=await import('./comparison.js');const {compileWr02Prototype}=await import('./wr02-aircraft.js');const {sceneCalibration}=await import('./scene-scale.js');
const data=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/airframe.json',import.meta.url))),reference=JSON.parse(await fs.readFile(new URL('../meshes/eight-wing/authored-wing.json',import.meta.url)));
const original=compileWing(),calibration=sceneCalibration(data.metadata.airframeLength);reference.materials={int:new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture(),metalnessMap:new T.Texture()})};
const comparison=createComparison({...reference,group:new T.Group()},original,new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial()),-1,calibration),wr02=compileWr02Prototype(original,comparison.wr02);
function merge(parts){const positions=[],indices=[];for(const p of parts){const at=positions.length/3;for(const x of p.positions)positions.push(x);for(const x of p.indices)indices.push(at+x);}return {positions:new T.Float32BufferAttribute(positions,3),index:new T.Uint32BufferAttribute(indices,1)};}
function geometryTree(parts){const g=merge(parts);return {...g,tree:surfaceTree(g.positions,g.index)};}
const body=geometryTree(data.parts),identity=new T.Matrix4();
const make=compiled=>{const model=createEightWings(data.metadata,compiled);return {model,frames:[false,true].map(moving=>geometryTree(compiled.batches.filter(b=>b.moving===moving).map(b=>({positions:b.geometry.attributes.position.array,indices:b.geometry.index?.array||Array.from({length:b.geometry.attributes.position.count},(_,i)=>i)}))))};};
const models={wr01:make(original),wr02:make(wr02)};


const {wingStowPose,stowStops,stowPhases,stowPreset}=await import('./stow-path.js');
const {sweptShape,certifySweptPair,certifySweptGround}=await import('./swept-clearance.js');
const bladesOnly=process.argv.includes('--blades-only'),margin=.0002,wingMargin=.002,baseIntervals=Number(process.argv.find((s,i)=>i>1&&!s.startsWith('--'))||64),bodyShape=sweptShape(body.tree,identity);
const report={scope:bladesOnly?'wings-and-ground':'full-airframe-wings-ground',marginM:calibration.length(margin),wingMarginM:calibration.length(wingMargin),groundMarginM:calibration.length(wingMargin),stops:stowStops,rotations:stowPreset.pairs,phases:stowPhases,variants:{}};
if(!Number.isInteger(baseIntervals)||baseIntervals<1)throw new Error('Interval count must be a positive integer');
const cuts=[...new Set([...Array.from({length:baseIntervals+1},(_,i)=>i/baseIntervals),...Object.values(stowPhases)])].sort((a,b)=>a-b);
for(const [name,{model,frames}]of Object.entries(models)){
 let intervals=0,subdivisions=0,pairChecks=0,maxDepth=0;
 function shapes(lo,hi){
  const mid=(lo+hi)/2;model.setProgress(mid);
  return model.wings.map(w=>{
   const a=wingStowPose(lo,w.mount),b=wingStowPose(hi,w.mount),c=wingStowPose(mid,w.mount),delta=key=>Math.max(Math.abs(c[key]-a[key]),Math.abs(b[key]-c[key]))*Math.PI/180;
   const motion={foldMid:c.foldDeg*Math.PI/180,foldDelta:delta('foldDeg'),ballDelta:delta('ballDeg'),yawDelta:delta('yawDeg'),rollDelta:delta('rollDeg')};
   return frames.map((f,k)=>sweptShape(f.tree,(k?w.fold:w.pin).matrixWorld,{...motion,moving:!!k}));
  });
 }
 function pairs(){const out=[];
  for(let i=0;i<8;i++)for(let k=0;k<2;k++){out.push({a:[i,k],ground:true,label:`${model.wings[i].mount.name} vs ground`});if(!bladesOnly)out.push({a:[i,k],b:null,label:`${model.wings[i].mount.name}/${k?'wing':'root'} vs airframe`});}
  for(let i=0;i<8;i++)for(let j=i+1;j<8;j++)for(let a=0;a<2;a++)for(let b=0;b<2;b++)out.push({a:[i,a],b:[j,b],label:`${model.wings[i].mount.name}/${a?'wing':'root'} vs ${model.wings[j].mount.name}/${b?'wing':'root'}`});
  return out;
 }
 function inspect(lo,hi,depth=0,only=null){
  intervals++;maxDepth=Math.max(maxDepth,depth);const state=shapes(lo,hi),failed=[];
  for(const pair of only||pairs()){pairChecks++;if(!(pair.ground?certifySweptGround(state[pair.a[0]][pair.a[1]],body.tree.box.min.y,wingMargin):certifySweptPair(state[pair.a[0]][pair.a[1]],pair.b?state[pair.b[0]][pair.b[1]]:bodyShape,pair.b?wingMargin:margin)))failed.push(pair);}
  if(failed.length){if(depth>=12){const error=new Error('Insufficient clearance');error.progress=(lo+hi)/2;error.pairs=failed.map(p=>p.label);throw error;}subdivisions++;inspect(lo,(lo+hi)/2,depth+1,failed);inspect((lo+hi)/2,hi,depth+1,failed);}
 }
 function poseOverlaps(progress){
  model.setProgress(progress);const state=model.wings.map(w=>frames.map((f,k)=>{const matrix=(k?w.fold:w.pin).matrixWorld;return {tree:f.tree,matrix,box:f.tree.box.clone().applyMatrix4(matrix)};})),hits=[];
  if(!bladesOnly)for(let i=0;i<8;i++)for(let k=0;k<2;k++){const q=state[i][k];if(body.tree.box.intersectsBox(q.box)&&surfacesIntersect(body.tree,q.tree,q.matrix))hits.push(`${model.wings[i].mount.name}/${k?'wing':'root'} vs airframe`);}
  for(let i=0;i<8;i++)for(let j=i+1;j<8;j++)for(let a=0;a<2;a++)for(let b=0;b<2;b++){const A=state[i][a],B=state[j][b];if(A.box.intersectsBox(B.box)&&surfacesIntersect(A.tree,B.tree,new T.Matrix4().copy(A.matrix).invert().multiply(B.matrix)))hits.push(`${model.wings[i].mount.name}/${a?'wing':'root'} vs ${model.wings[j].mount.name}/${b?'wing':'root'}`);}
  return hits;
 }
 const stageConflicts=[0,.25,.5,.75,1].map(progress=>({progress,pairs:poseOverlaps(progress)})).filter(p=>p.pairs.length);
 if(stageConflicts.length){report.variants[name]={status:'blocked',continuous:false,stageConflicts};console.log(name,JSON.stringify(report.variants[name]));model.setProgress(0);continue;}
 try{for(let i=1;i<cuts.length;i++){inspect(cuts[i-1],cuts[i]);if(i%8===0)console.log(`${name}: ${i}/${cuts.length-1} intervals certified`);}report.variants[name]={status:'clear',continuous:true,baseIntervals,intervals,subdivisions,maxDepth,pairChecks};}
 catch(error){report.variants[name]={status:'blocked',continuous:false,firstConflict:{progress:error.progress,pairs:error.pairs,message:error.message}};}
 model.setProgress(0);console.log(name,JSON.stringify(report.variants[name]));
}
await fs.writeFile(new URL(bladesOnly?'./blade-stow-clearance.json':'./stow-clearance.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));if(Object.values(report.variants).some(v=>v.status!=='clear'))process.exitCode=1;
