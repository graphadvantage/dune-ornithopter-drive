import * as THREE from '../wing-root/vendor/three.module.js';
import { authoredProfile } from './authored-profile.js';

// One rigid frame for reference display and WR-02's neutral planform. Never
// interpolate toward the purchased blade's pitched Y coordinates along a span.
export function authoredFrame(bladeParts){
  const profile=authoredProfile(bladeParts,{findSlot:false});
  const point=(x,u)=>{const [a,b]=profile.section(x).intervals[0],z=a+(b-a)*u;return new THREE.Vector3(x,profile.height(x,z).mid,z);};
  const near=profile.min+(profile.max-profile.min)*.2,far=profile.min+(profile.max-profile.min)*.7;
  const a=point(near,.2),normal=point(near,.8).sub(a).cross(point(far,.5).sub(a)).normalize();
  if(normal.y<0)normal.negate();
  const quaternion=new THREE.Quaternion().setFromUnitVectors(normal,new THREE.Vector3(0,1,0));
  function parts(source){return source.map(part=>{
    const positions=[],normals=[];
    for(let i=0;i<part.positions.length;i+=3){
      positions.push(...new THREE.Vector3(...part.positions.slice(i,i+3)).applyQuaternion(quaternion).toArray());
      if(part.normals)normals.push(...new THREE.Vector3(...part.normals.slice(i,i+3)).applyQuaternion(quaternion).toArray());
    }
    return {...part,positions,...(part.normals?{normals}:{})};
  });}
  return {quaternion,parts};
}
