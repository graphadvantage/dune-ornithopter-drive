// Sections of the purchased carbon skin in ball-centred coordinates. Projecting
// the actual triangles preserves both the tapered outline and the through-slot.
export function authoredProfile(parts,{findSlot=true}={}){
  if(!parts?.length)throw new Error('Authored carbon skin missing; regenerate eight-wing assets');
  const triangles=[],vertices=[],indices=[],faceUVs=[],weld=new Map();
  for(const part of parts){
    const ids=[];
    for(let i=0;i<part.positions.length;i+=3){
      const p=part.positions.slice(i,i+3),key=p.map(v=>v.toFixed(8)).join(',');
      if(!weld.has(key)){weld.set(key,vertices.length);vertices.push(p);}
      ids.push(weld.get(key));
    }
    for(let i=0;i<part.indices.length;i+=3){
      const corners=part.indices.slice(i,i+3),t=corners.map(k=>ids[k]);indices.push(t);triangles.push(t.map(k=>vertices[k]));
      faceUVs.push(corners.map(k=>part.uv?part.uv.slice(k*2,k*2+2):[0,0]));
    }
  }
  const xs=[...new Set(vertices.map(p=>p[0]))].sort((a,b)=>a-b),min=xs[0],max=xs.at(-1),cache=new Map();
  function section(at){
    const x=Math.max(min+1e-7,Math.min(max-1e-7,at)),key=x.toFixed(7);
    if(cache.has(key))return cache.get(key);
    const segments=[];
    for(const t of triangles){
      const hits=[];
      for(let j=0;j<3;j++){
        const a=t[j],b=t[(j+1)%3],dx=b[0]-a[0];
        if(Math.abs(dx)<1e-12)continue;
        const u=(x-a[0])/dx;
        if(u>=-1e-8&&u<=1+1e-8)hits.push([a[1]+u*(b[1]-a[1]),a[2]+u*(b[2]-a[2])]);
      }
      if(hits.length>=2)segments.push([hits[0],hits[1]]);
    }
    const spans=segments.map(s=>[Math.min(s[0][1],s[1][1]),Math.max(s[0][1],s[1][1])]).sort((a,b)=>a[0]-b[0]);
    const intervals=[];
    for(const s of spans){const last=intervals.at(-1);if(last&&s[0]<=last[1]+1e-6)last[1]=Math.max(last[1],s[1]);else intervals.push([...s]);}
    const result={intervals,segments};cache.set(key,result);return result;
  }
  function height(x,z){
    const s=section(x),ys=[];
    for(const [a,b] of s.segments){
      const dz=b[1]-a[1];
      if(Math.abs(dz)<1e-10){if(Math.abs(z-a[1])<1e-6)ys.push(a[0],b[0]);continue;}
      const u=(z-a[1])/dz;if(u>=-1e-6&&u<=1+1e-6)ys.push(a[0]+u*(b[0]-a[0]));
    }
    if(!ys.length){
      // The vent axis lies in the open cutout: interpolate its adjacent lips.
      const all=s.segments.flat(),near=all.sort((a,b)=>Math.abs(a[1]-z)-Math.abs(b[1]-z));
      return {mid:near[0]?.[0]||0,half:0};
    }
    const lo=Math.min(...ys),hi=Math.max(...ys);return {mid:(lo+hi)/2,half:(hi-lo)/2};
  }
  const gaps=[];
  for(let i=0;findSlot&&i<xs.length-1;i++){
    const s=section((xs[i]+xs[i+1])/2).intervals;
    if(s.length===2&&s[1][0]-s[0][1]>.01)gaps.push([xs[i],xs[i+1]]);
  }
  if(findSlot&&!gaps.length)throw new Error('Authored trailing cutout not found');
  return {vertices,indices,faceUVs,section,height,min,max,slotStart:gaps[0]?.[0],slotEnd:gaps.at(-1)?.[1]};
}
