import * as THREE from '../wing-root/vendor/three.module.js';
import {jetCraft} from '../jet-wing-simulator/jet-wing.js';

// Locate the two outlet faces at the actual aft end of the imported fuselage.
// Positions stay in CAD coordinates under the aircraft's calibrated parent.
export function tailEmitters(data){
  const hull=data.parts.find(part=>part.name==='Fuz'&&part.material==='fuz');
  const points=[];for(let i=0;i<hull.positions.length;i+=3)points.push(new THREE.Vector3(...hull.positions.slice(i,i+3)));
  const aft=Math.max(...points.map(p=>p.z));
  return [-1,1].flatMap(side=>{
    const face=points.filter(p=>p.z>=aft-.02&&p.x*side>0),box=new THREE.Box3().setFromPoints(face),center=box.getCenter(new THREE.Vector3());
    const width=box.max.x-box.min.x,height=box.max.y-box.min.y;
    return [-1,0,1].map(lane=>new THREE.Vector3(center.x+lane*width*.28,center.y-side*lane*height*.18,aft+.015));
  });
}
export function createTailExhaust(data,units,{starts=tailEmitters(data),name='Tail thrust-vectoring exhaust',referenceKg=jetCraft.tailJetKg,reachM=3.2}={}){
  const steps=18,planes=2,geometry=new THREE.BufferGeometry();
  const positions=new THREE.Float32BufferAttribute(new Float32Array(starts.length*planes*steps*2*3),3),colors=new THREE.Float32BufferAttribute(new Float32Array(starts.length*planes*steps*2*4),4),indices=[];
  for(let strip=0;strip<starts.length*planes;strip++)for(let i=0;i<steps-1;i++){const a=(strip*steps+i)*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
  geometry.setAttribute('position',positions);geometry.setAttribute('color',colors);geometry.setIndex(indices);
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));
  mesh.name=name;mesh.frustumCulled=false;
  const direction=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(),at=new THREE.Vector3(),hot=new THREE.Color(0xd9480f),cool=new THREE.Color(0x2f7fb5),tint=new THREE.Color();
  function update(tail,{time=0,show=true}={}){
    // The model supplies forces ON the craft. Exhaust travels the other way:
    // +X right, +Y up, +Z aft (the forward force is along -Z).
    direction.set(-tail.sideKg,-tail.upKg,tail.forwardKg);
    const valve=THREE.MathUtils.clamp(direction.length()/referenceKg,0,1);
    mesh.visible=show&&valve>0;if(!mesh.visible)return;
    direction.normalize();right.crossVectors(new THREE.Vector3(0,1,0),direction).normalize();up.crossVectors(direction,right).normalize();
    let index=0;
    // Same reach, spreading width, hot-to-cool colors and moving dash formula
    // as the wingtip exhaust; crossed ribbons keep it legible from any view.
    for(const [line,start] of starts.entries())for(const across of [right,up])for(let i=0;i<steps;i++){
      const t=i/(steps-1),distance=t*reachM/units*(.25+.75*valve),width=(.015+.04*t)/units;
      const alpha=(1-t)**.6*(.35+.6*valve)*(.5+.5*Math.sin((t*3-time*1.6+line*.19)*Math.PI*2)**2);
      at.copy(start).addScaledVector(direction,distance);tint.copy(hot).lerp(cool,Math.min(1,t*1.2));
      for(const side of [-1,1]){positions.setXYZ(index,at.x+side*width*across.x,at.y+side*width*across.y,at.z+side*width*across.z);colors.setXYZW(index++,tint.r,tint.g,tint.b,alpha);}
    }
    positions.needsUpdate=colors.needsUpdate=true;
  }
  return {mesh,starts,steps,update};
}
