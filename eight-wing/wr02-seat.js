import * as THREE from '../wing-root/vendor/three.module.js';
import { authoredProfile } from './authored-profile.js';

const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function polygonClip(poly,distance){
  const out=[];for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b),ka=da>=-1e-10,kb=db>=-1e-10;
    if(ka)out.push(a);if(ka!==kb)out.push(lerp(a,b,da/(da-db)));
  }return out;
}
const pointKey=p=>p.slice(0,3).map(v=>v.toFixed(7)).join(',');
function partGeometry(part){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(part.normals,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(part.uv,2));g.setAttribute('uv1',g.attributes.uv);g.setIndex(part.indices);g.computeBoundingBox();g.computeBoundingSphere();return g;
}

// Cut only the buried root end and extrude its actual airfoil section back to
// the mount stop. Every vertex beyond the cut plane keeps its position/UV.
export function extendBladeRoot(geometry,cutX,stopX){
  cutX=Math.fround(cutX);stopX=Math.fround(stopX);
  const p=geometry.attributes.position,n=geometry.attributes.normal,t=geometry.attributes.uv,index=geometry.index;
  const positions=Array.from(p.array),normals=Array.from(n.array),uv=Array.from(t.array),indices=[],segments=[],snap=new Map();
  const vertex=k=>[p.getX(k),p.getY(k),p.getZ(k),n.getX(k),n.getY(k),n.getZ(k),t.getX(k),t.getY(k)];
  function emit(v){const id=positions.length/3;positions.push(...v.slice(0,3));normals.push(...v.slice(3,6));uv.push(...v.slice(6,8));return id;}
  for(let i=0;i<index.count;i+=3){
    const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)],tri=ids.map(vertex);
    if(tri.every(v=>v[0]>=cutX)){indices.push(...ids);continue;}
    if(tri.every(v=>v[0]<cutX))continue;
    let poly=polygonClip(tri,v=>v[0]-cutX);
    for(const v of poly)if(Math.abs(v[0]-cutX)<1e-8){const key=pointKey(v);if(!snap.has(key))snap.set(key,[cutX,Math.fround(v[1]),Math.fround(v[2])]);v.splice(0,3,...snap.get(key));}
    poly=poly.filter((v,i)=>!i||pointKey(v)!==pointKey(poly[i-1]));if(poly.length>1&&pointKey(poly[0])===pointKey(poly.at(-1)))poly.pop();
    const hits=[...new Map(poly.filter(v=>Math.abs(v[0]-cutX)<1e-8).map(v=>[pointKey(v),v])).values()];
    if(hits.length>=2&&pointKey(hits[0])!==pointKey(hits[1]))segments.push([hits[0],hits[1]]);
    const ids2=poly.map(emit);for(let j=1;j<ids2.length-1;j++)indices.push(ids2[0],ids2[j],ids2[j+1]);
  }
  const points=new Map(),adj=new Map(),edges=new Set();
  for(const [a,b] of segments){const ka=pointKey(a),kb=pointKey(b),key=[ka,kb].sort().join('|');if(edges.has(key))continue;edges.add(key);points.set(ka,a);points.set(kb,b);for(const [u,v]of[[ka,kb],[kb,ka]]){if(!adj.has(u))adj.set(u,[]);adj.get(u).push(v);}}
  const start=adj.keys().next().value,ring=[];let previous=null,current=start;
  do{ring.push(points.get(current));const next=adj.get(current)?.find(k=>k!==previous);previous=current;current=next;}while(current&&current!==start&&ring.length<=points.size);
  if(current!==start||ring.length<4||ring.length!==points.size)throw new Error('Wing insertion section is not a closed contour');
  const centreY=ring.reduce((s,v)=>s+v[1],0)/ring.length,centreZ=ring.reduce((s,v)=>s+v[2],0)/ring.length;
  function tri(vertices,desired){
    const [a,b,c]=vertices,normal=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(new THREE.Vector3(c[0]-a[0],c[1]-a[1],c[2]-a[2]));
    if(normal.dot(desired)<0)[vertices[1],vertices[2]]=[vertices[2],vertices[1]];
    normal.normalize();for(const v of vertices)indices.push(emit([...v.slice(0,3),...normal.toArray(),...v.slice(6,8)]));
  }
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],af=[stopX,...a.slice(1)],bf=[stopX,...b.slice(1)],outward=new THREE.Vector3(0,(a[1]+b[1])/2-centreY,(a[2]+b[2])/2-centreZ);
    tri([af,bf,b],outward);tri([af,b,a],outward);
  }
  // Keep every collinear section vertex on the end cap, so its edges pair
  // exactly with the extruded shell instead of creating triangulation T-joints.
  const capCentre=[stopX,centreY,centreZ,-1,0,0,...ring[0].slice(6,8)];
  for(let i=0;i<ring.length;i++)tri([capCentre,[stopX,...ring[i].slice(1)],[stopX,...ring[(i+1)%ring.length].slice(1)]],new THREE.Vector3(-1,0,0));
  const used=new Map(),compact={positions:[],normals:[],uv:[],indices:[]};
  for(const id of indices){if(!used.has(id)){used.set(id,compact.positions.length/3);compact.positions.push(...positions.slice(id*3,id*3+3));compact.normals.push(...normals.slice(id*3,id*3+3));compact.uv.push(...uv.slice(id*2,id*2+2));}compact.indices.push(used.get(id));}
  return {geometry:partGeometry(compact),ring,cutX,stopX};
}

// Measure just the inserted section for fit regression checks.
export function insertionProfile(geometry,pin,entry,end){
  const p=geometry.attributes.position,index=geometry.index,root={positions:[],indices:[]},used=new Map();
  for(let i=0;i<index.count;i+=3){
    const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)],xs=ids.map(k=>p.getX(k)+pin);
    if(Math.min(...xs)>end||Math.max(...xs)<entry)continue;
    for(const k of ids){if(!used.has(k)){used.set(k,root.positions.length/3);root.positions.push(p.getX(k)+pin,p.getY(k),p.getZ(k));}root.indices.push(used.get(k));}
  }
  return authoredProfile([root],{findSlot:false});
}
