import {stowPreset} from './stow-preset.js';
export {stowPreset};
export const stowStops=Object.freeze(Object.fromEntries(Object.entries(stowPreset.pairs).map(([key,p])=>[key,Object.freeze({foldDeg:90,rollDeg:p.x,yawDeg:p.y,ballDeg:-p.z})])));
// Four ordered stages. Reversing progress fully opens the forward joints
// before the aft balls return to neutral, then opens the neutral aft joints.
export const stowPhases=Object.freeze({aftFoldStart:0,aftFoldEnd:.25,aftPivotStart:.25,aftPivotEnd:.5,forwardFoldStart:.5,forwardFoldEnd:.75,forwardPivotStart:.75,forwardPivotEnd:1});
const ease=(p,a,b)=>{const t=Math.max(0,Math.min(1,(p-a)/(b-a)));return t*t*(3-2*t);};
export function wingStowPose(progress,mount){
  const aft=mount.name.includes('aft'),level=mount.name.includes('upper')?'upper':'lower',target=stowPreset.pairs[`${level} ${aft?'aft':'forward'}`],phase=stowPhases;
  const fold= ease(progress,aft?phase.aftFoldStart:phase.forwardFoldStart,aft?phase.aftFoldEnd:phase.forwardFoldEnd);
  const pivot=ease(progress,aft?phase.aftPivotStart:phase.forwardPivotStart,aft?phase.aftPivotEnd:phase.forwardPivotEnd);
  const rotationDeg=pivot===1?{...target}:Object.fromEntries(['x','y','z'].map(axis=>[axis,pivot===0?0:target[axis]*pivot]));
  return {foldDeg:90*fold,rollDeg:rotationDeg.x,yawDeg:rotationDeg.y,ballDeg:-rotationDeg.z,rotationDeg};
}
