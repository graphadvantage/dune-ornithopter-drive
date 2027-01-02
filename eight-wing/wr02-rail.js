import * as THREE from '../wing-root/vendor/three.module.js';

// Rebuild WR-02's retained rail reinforcement INSIDE the authored perimeter.
// Include every authored X break: the old five-station loft bridged the tip
// bend and mapped its last station onto the full chord after the slot closed.
export function authoredRailCore(profile,neutralY,camber,pin){
  const xs=[profile.slotStart+1e-4,profile.slotEnd-1e-4,...profile.vertices.map(p=>p[0])]
    .filter(x=>x>profile.slotStart&&x<profile.slotEnd).sort((a,b)=>a-b);
  const stations=[];
  for(const x of xs){
    if(stations.length&&x-stations.at(-1).x<1e-7)continue;
    const intervals=profile.section(x).intervals;if(intervals.length!==2)continue;
    const [left,right]=intervals[1],width=right-left,centre=(left+right)/2;
    if(width<1e-5)continue;
    stations.push({x,left:centre-width*.25,right:centre+width*.25,outerLeft:left,outerRight:right,
      y:neutralY+camber(x,centre),halfDepth:.001});
  }
  if(stations.length<2)throw new Error('Authored perimeter rail is missing');
  const positions=[],uv=[],indices=[];
  for(let i=0;i<stations.length;i++){
    const {x,left,right,y,halfDepth:h}=stations[i];
    for(const [z,dy] of [[left,h],[right,h],[right,-h],[left,-h]]){positions.push(x-pin,y+dy,z);uv.push(0,0);}
    if(i)for(let j=0;j<4;j++){
      const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4,c=i*4+j,d=i*4+(j+1)%4;
      indices.push(a,b,c,b,d,c);
    }
  }
  indices.push(0,2,1,0,3,2);const end=(stations.length-1)*4;indices.push(end,end+1,end+2,end,end+2,end+3);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return {geometry,stations};
}
