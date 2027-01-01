import { cowlOuter } from '../wing-root/structure.js';

export const pairKeys=Object.freeze(['lower forward','lower aft','upper forward','upper aft']);
export const pairKey=mount=>pairKeys.find(key=>mount.name.endsWith(key));
export const overrideExtraDegrees=15;
export const spinLimit=180+overrideExtraDegrees;
export const overrideStorageKey='eight-wing.pair-overrides.v1';
const rad=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const cleanAngle=value=>Number.isFinite(Number(value))?Number(value):0;

// The rotating cowl is a surface of revolution. At first rim contact the cup
// lip and cone meet in the plane of tilt. Reserve 1 mm local at the circular
// rim, including the measured offset between cup and ball centres. This is a
// cup-edge limit, not a claim about blade/body clearance under manual poses.
export function cupTiltLimit(mount,margin=.001){
  const delta=mount.rimCenter.map((v,i)=>v-mount.position[i]),d=delta.reduce((s,v,i)=>s+v*mount.axis[i],0),lengthSq=delta.reduce((s,v)=>s+v*v,0),lateral=Math.sqrt(Math.max(0,lengthSq-d*d));
  const radius=mount.openingRadius-lateral-margin;
  const gap=angle=>{const c=Math.cos(angle),s=Math.sin(angle),x=d*c+radius*s,r=radius*c-d*s;return r-cowlOuter(x);};
  let lo=0,hi=45*rad;
  if(gap(lo)<=0)return 0;
  for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(gap(mid)>0)lo=mid;else hi=mid;}
  return lo/rad;
}
export function pairTiltLimits(mounts){
  return Object.fromEntries(pairKeys.map(key=>[key,Math.min(...mounts.filter(m=>pairKey(m)===key).map(m=>cupTiltLimit(m)))+overrideExtraDegrees]));
}
export function axisRange(angles,axis,limit){
  if(axis==='x')return [-spinLimit,spinLimit];
  const other=axis==='y'?'z':'y',c=Math.cos(cleanAngle(angles[other])*rad),ratio=Math.cos(limit*rad)/Math.max(1e-12,c);
  const extent=Math.acos(clamp(ratio,-1,1))/rad;
  // Round inward so the 0.1-degree endpoint stays inside the configured envelope.
  const safe=Math.floor((extent+1e-9)*10)/10;return [-safe,safe];
}
export function clampAngles(angles,limit,changedAxis=null){
  const stepLimit=Math.floor((limit+1e-9)*10)/10;
  const result={x:clamp(cleanAngle(angles.x),-spinLimit,spinLimit),y:clamp(cleanAngle(angles.y),-stepLimit,stepLimit),z:clamp(cleanAngle(angles.z),-stepLimit,stepLimit)};
  if(changedAxis==='y'||changedAxis==='z'){
    const [a,b]=axisRange(result,changedAxis,limit);result[changedAxis]=clamp(result[changedAxis],a,b);
  }else {
    const [a,b]=axisRange(result,'z',limit);result.z=clamp(result.z,a,b);
  }
  return result;
}
export function readSavedOverrides(text,limits){
  try{
    const value=JSON.parse(text);if(value?.version!==1||typeof value.enabled!=='boolean')return null;
    const pairs=Object.fromEntries(pairKeys.map(key=>[key,clampAngles(value.pairs?.[key]||{},limits[key])]));
    return {enabled:value.enabled,progress:clamp(cleanAngle(value.foldProgress)/100,0,1),pairs};
  }catch{return null;}
}
export function overrideSnapshot(state,progress){
  const rounded=n=>Math.round(n*1000)/1000;
  return {version:1,enabled:state.enabled,rangeExtensionDegrees:overrideExtraDegrees,frame:'cup-local rotation (degrees)',eulerOrder:'ZYX',foldProgress:rounded(progress*100),pairs:Object.fromEntries(pairKeys.map(key=>[key,Object.fromEntries(['x','y','z'].map(axis=>[axis,rounded(state.pairs[key][axis])]))]))};
}
