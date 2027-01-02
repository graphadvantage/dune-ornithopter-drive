// Split the recessed ramp hull from the enclosing, raised airframe flanges.
// Work on a derived render mesh: positions/normals/UVs in the licensed source
// asset and the existing kick-plate partition are never modified.
export const flangeReferenceDegrees=-20;
const frontSlope=(.711747-.680623)/(-1.304958+1.48255);
const u=p=>p[2]-frontSlope*p[1];
// The moving hull fits BETWEEN the inner faces of the two-cutout spars.
// Keep 5 mm source-frame clearance to those faces; aft, follow the inner lip.
const sparInside=.3967417,clearance=.005;
const profile=[
  [-2,sparInside-clearance],
  [1.8,sparInside-clearance],
  [u([0,-1.570268,2.223527]),.376808-clearance],
  [u([0,-1.634905,2.704315]),.338457-clearance],
  [u([0,-1.844962,3.996188]),.24596-clearance],
];
const epsilon=1e-9;
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function cut(polygon,distance){
  if(polygon.every(v=>Math.abs(distance(v.p))<=epsilon))return [polygon,[]];
  const inside=[],outside=[];
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length],da=distance(a.p),db=distance(b.p);
    if(da<=epsilon)inside.push(a);if(da>=-epsilon)outside.push(a);
    if(da>epsilon&&db<-epsilon||da<-epsilon&&db>epsilon){
      const t=da/(da-db),v={p:lerp(a.p,b.p,t),n:a.n?lerp(a.n,b.n,t):null,uv:a.uv?lerp(a.uv,b.uv,t):null};inside.push(v);outside.push(v);
    }
  }
  return [inside,outside];
}
function area(a,b,c){const ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]);return Math.hypot(ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0])/2;}
function output(){return {positions:[],normals:[],uv:[],indices:[],sourceTriangles:[],capTriangles:0};}
function emit(mesh,polygon,source){
  for(let i=1;i<polygon.length-1;i++){
    const tri=[polygon[0],polygon[i],polygon[i+1]];if(area(...tri.map(v=>v.p))<1e-13)continue;
    for(const v of tri){mesh.indices.push(mesh.positions.length/3);mesh.positions.push(...v.p);mesh.normals.push(...v.n);if(v.uv)mesh.uv.push(...v.uv);}
    mesh.sourceTriangles.push(source);if(source===null)mesh.capTriangles++;
  }
}
export function rampHalfWidth(at){
  const index=profile.findIndex((p,i)=>i>0&&at<=p[0]);
  if(index<0)return profile.at(-1)[1];
  const a=profile[index-1],b=profile[index];return a[1]+(b[1]-a[1])*(at-a[0])/(b[0]-a[0]);
}
export function splitRampHull(part,triangleIndices){
  const ramp=output(),flanges=output();
  for(const source of triangleIndices){
    let polygon=part.indices.slice(source*3,source*3+3).map(i=>({p:part.positions.slice(i*3,i*3+3),n:part.normals.slice(i*3,i*3+3),uv:part.uv?.slice(i*2,i*2+2)}));
    let before;[polygon,before]=cut(polygon,p=>profile[0][0]-u(p));emit(flanges,before,source);
    for(let band=0;band<profile.length&&polygon.length>=3;band++){
      let piece;
      if(band<profile.length-1)[piece,polygon]=cut(polygon,p=>u(p)-profile[band+1][0]);else {piece=polygon;polygon=[];}
      const a=profile[band],b=profile[band+1]??[a[0]+1,a[1]],slope=(b[1]-a[1])/(b[0]-a[0]);
      const width=p=>a[1]+slope*(u(p)-a[0]);
      for(const sign of [1,-1]){let outer;[piece,outer]=cut(piece,p=>sign*p[0]-width(p));emit(flanges,outer,source);}
      emit(ramp,piece,source);
    }
  }
  capRampSplit(ramp,flanges);
  closeRampAftEnd(ramp);
  for(const mesh of [ramp,flanges]){
    if(!mesh.uv.length)delete mesh.uv;
    mesh.bounds=[0,1].map(high=>[0,1,2].map(axis=>mesh.positions.reduce((best,v,i)=>i%3===axis?(high?Math.max(best,v):Math.min(best,v)):best,high?-Infinity:Infinity)));
  }
  return {ramp,flanges,boundary:{frontSlope,profile:profile.map(p=>[...p])}};
}

function boundaryEdges(mesh,onSurface){
  const edges=new Map(),key=p=>p.map(x=>Math.round(x*1e7)).join(',');
  for(let i=0;i<mesh.positions.length;i+=9){
    const v=[0,1,2].map(j=>mesh.positions.slice(i+j*3,i+j*3+3));
    for(const [a,b] of [[v[0],v[1]],[v[1],v[2]],[v[2],v[0]]]){
      const k=[key(a),key(b)].sort().join('|'),edge=edges.get(k);if(edge)edge.count++;else edges.set(k,{a,b,count:1});
    }
  }
  return [...edges.values()].filter(e=>e.count===1&&onSurface(e.a)&&onSurface(e.b)).map(e=>[e.a,e.b]);
}
function loopsFromEdges(edges,closeEnds){
  const key=p=>p.map(x=>Math.round(x*1e7)).join(','),points=new Map(),graph=new Map();
  function add(a,b){const ka=key(a),kb=key(b);if(ka===kb)return;points.set(ka,a);points.set(kb,b);for(const [x,y] of [[ka,kb],[kb,ka]]){if(!graph.has(x))graph.set(x,new Set());graph.get(x).add(y);}}
  for(const [a,b] of edges)add(a,b);
  if(closeEnds)closeEnds([...graph].filter(([,n])=>n.size===1).map(([k])=>points.get(k)),add);
  if([...graph.values()].some(n=>n.size!==2))throw new Error('Ramp cut edge is not a simple closed contour.');
  const unused=new Set(graph.keys()),loops=[];
  while(unused.size){const start=unused.values().next().value,loop=[];let previous=null,current=start;
    do {loop.push(points.get(current));unused.delete(current);const next=[...graph.get(current)].find(k=>k!==previous);previous=current;current=next;}while(current!==start&&loop.length<=graph.size);
    if(current!==start)throw new Error('Unclosed ramp cut contour.');loops.push(loop);
  }
  return loops;
}
function triangulate(polygon,project){
  const points=polygon.map(project),ids=polygon.map((_,i)=>i),triangles=[];
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const signed=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
  if(signed<0)ids.reverse();
  while(ids.length>3){let found=false;
    for(let i=0;i<ids.length;i++){
      const a=ids[(i+ids.length-1)%ids.length],b=ids[i],c=ids[(i+1)%ids.length],turn=cross(points[a],points[b],points[c]);
      if(Math.abs(turn)<1e-13){ids.splice(i,1);found=true;break;}
      if(turn<0)continue;
      if(ids.some(j=>j!==a&&j!==b&&j!==c&&cross(points[a],points[b],points[j])>1e-12&&cross(points[b],points[c],points[j])>1e-12&&cross(points[c],points[a],points[j])>1e-12))continue;
      triangles.push([polygon[a],polygon[b],polygon[c]]);ids.splice(i,1);found=true;break;
    }
    if(!found)throw new Error('Cannot triangulate ramp cut contour.');
  }
  if(ids.length===3)triangles.push(ids.map(i=>polygon[i]));return triangles;
}
function capRampSplit(ramp,flanges){
  function cap(triangle,normal){
    const length=Math.hypot(...normal),n=normal.map(x=>x/length);
    const a=triangle[1].map((x,i)=>x-triangle[0][i]),b=triangle[2].map((x,i)=>x-triangle[0][i]);
    const cross=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    if(cross.reduce((sum,x,i)=>sum+x*n[i],0)<0)triangle=[...triangle].reverse();
    emit(ramp,triangle.map(p=>({p,n,uv:[u(p),p[1]]})),null);
    emit(flanges,[...triangle].reverse().map(p=>({p,n:n.map(x=>-x),uv:[u(p),p[1]]})),null);
  }
  for(const sign of [1,-1]){
    const edges=boundaryEdges(ramp,p=>Math.abs(sign*p[0]-rampHalfWidth(u(p)))<1e-7);
    const loops=loopsFromEdges(edges,(ends,add)=>{
      const front=ends.filter(p=>Math.abs(u(p)-profile[0][0])<1e-7).sort((a,b)=>a[1]-b[1]);
      const aft=ends.filter(p=>!front.includes(p)).sort((a,b)=>u(a)-u(b));
      for(const set of [front,aft]){if(set.length%2)throw new Error('Unpaired ramp cut endpoint.');for(let i=0;i<set.length;i+=2)add(set[i],set[i+1]);}
    });
    for(const loop of loops){
      let polygon=loop.map(p=>({p}));
      for(let band=0;band<profile.length&&polygon.length>=3;band++){
        let piece;if(band<profile.length-1)[piece,polygon]=cut(polygon,p=>u(p)-profile[band+1][0]);else {piece=polygon;polygon=[];}
        const a=profile[band],b=profile[band+1]??[a[0]+1,a[1]],slope=(b[1]-a[1])/(b[0]-a[0]);
        for(const triangle of triangulate(piece.map(v=>v.p),p=>[u(p),p[1]]))cap(triangle,[sign,slope*frontSlope,-slope]);
      }
    }
  }
  const front=boundaryEdges(ramp,p=>Math.abs(u(p)-profile[0][0])<1e-7);
  for(const loop of loopsFromEdges(front))for(const triangle of triangulate(loop,p=>[p[0],p[1]]))cap(triangle,[0,frontSlope,-1]);
}

// The kick-plate partition exposes the ramp's aft section. Close its existing
// six-edge contour with two bands, preserving the measured bend in that end.
function closeRampAftEnd(ramp){
  const hingeZ=4.0178111;
  const edges=boundaryEdges(ramp,p=>p[2]>=hingeZ-1e-7);
  const contours=loopsFromEdges(edges);
  ramp.aftEndCapTriangles=0;
  for(const contour of contours){
    const rows=[];
    for(const p of contour){let row=rows.find(row=>Math.abs(row[0][1]-p[1])<1e-7);if(row)row.push(p);else rows.push([p]);}
    rows.sort((a,b)=>b[0][1]-a[0][1]);
    if(rows.length<2||rows.some(row=>row.length!==2))throw new Error('Unexpected ramp aft-end contour.');
    for(const row of rows)row.sort((a,b)=>a[0]-b[0]);
    for(let i=0;i<rows.length-1;i++){
      const [tl,tr]=rows[i],[bl,br]=rows[i+1];
      for(let triangle of [[tl,bl,br],[tl,br,tr]]){
        const [a,b,c]=triangle,ab=b.map((v,j)=>v-a[j]),ac=c.map((v,j)=>v-a[j]);
        let n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
        if(n[2]<0){triangle=[a,c,b];n=n.map(v=>-v);}
        const length=Math.hypot(...n);n=n.map(v=>v/length);
        emit(ramp,triangle.map(p=>({p,n,uv:[p[0]+.5,-p[1]]})),null);
        ramp.aftEndCapTriangles++;
      }
    }
  }
}
