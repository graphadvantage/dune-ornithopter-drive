import {rampHalfWidth} from './ramp-hull.js';

// Narrow only the hinged end in a derived buffer; retain the free edge, hinge
// center, topology, thickness and UVs of the source plate.
export function narrowKickPlate(part,indices,hinge){
  const result={...part,positions:[...part.positions],indices:[...indices]};
  const ids=[...new Set(indices)],aft=Math.max(...ids.map(i=>part.positions[i*3+2]));
  const half=Math.max(...ids.filter(i=>part.positions[i*3+2]<hinge[2]+.04).map(i=>Math.abs(part.positions[i*3])));
  // The ramp uses the same longitudinal coordinate for its tapered cut profile.
  const slope=(.711747-.680623)/(-1.304958+1.48255);
  const target=rampHalfWidth(hinge[2]-slope*hinge[1]);
  const ratio=Math.min(1,target/half);
  for(const i of ids){const z=part.positions[i*3+2],t=Math.max(0,Math.min(1,(z-hinge[2])/(aft-hinge[2]))),blend=1-t*t*(3-2*t);result.positions[i*3]*=1-(1-ratio)*blend;}
  result.bounds=[0,1].map(high=>[0,1,2].map(axis=>(high?Math.max:Math.min)(...ids.map(i=>result.positions[i*3+axis]))));
  return {part:result,hingeHalfWidth:target,sourceHalfWidth:half};
}
