export function connectedComponents(part){
  // Match the survey's weld tolerance and stable component ordering. Geometry
  // remains in place; a component gets its own index buffer for highlighting.
  const n=part.positions.length/3,parent=Array.from({length:n},(_,i)=>i),weld=new Map();
  function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
  function join(a,b){parent[find(b)]=find(a);}
  const used=new Set(part.indices);
  for(const i of used){const p=part.positions.slice(i*3,i*3+3),key=p.map(x=>Math.round(x*10000)).join(',');if(weld.has(key))join(i,weld.get(key));else weld.set(key,i);}
  for(let i=0;i<part.indices.length;i+=3){join(part.indices[i],part.indices[i+1]);join(part.indices[i],part.indices[i+2]);}
  const groups=new Map();for(const i of used){const r=find(i);if(!groups.has(r))groups.set(r,{ids:[],indices:[]});groups.get(r).ids.push(i);}
  for(let i=0;i<part.indices.length;i+=3)groups.get(find(part.indices[i])).indices.push(...part.indices.slice(i,i+3));
  return [...groups.values()].sort((a,b)=>Math.min(...a.ids.map(i=>part.positions[i*3+2]))-Math.min(...b.ids.map(i=>part.positions[i*3+2]))||Math.min(...a.ids)-Math.min(...b.ids));
}

// Exact face partitions allow welded authored surfaces to articulate separately.
// Every source triangle belongs to exactly one part; shared seam vertices may
// be referenced by both, while their original coordinates/normals/UVs stay put.
export function catalogGeometry(part,specs){
  const cc=connectedComponents(part),byFirst=new Map(cc.map(c=>[Math.min(...c.ids),c]));
  const plain=new Map(specs.filter(s=>!s.triangleIndices).map(s=>[s.firstVertex,s]));
  const sliced=specs.filter(s=>s.triangleIndices),sources=new Set(sliced.map(s=>s.sourceFirstVertex));
  const entries=[],remaining=[],claimed=new Set(),sourceVertices=new Map();
  for(const first of sources){const c=byFirst.get(first);if(!c)throw new Error(`Missing partition source in ${part.name}`);sourceVertices.set(first,new Set(c.ids));}
  function entry(spec,indices){
    const ids=[...new Set(indices)];
    if(ids.length!==spec.vertexCount||Math.min(...ids)!==spec.firstVertex)throw new Error(`Component changed: ${part.name}/${spec.component}; regenerate catalog.`);
    entries.push({spec,indices,ids});
  }
  for(const spec of sliced){
    const allowed=sourceVertices.get(spec.sourceFirstVertex),indices=[];
    for(const t of spec.triangleIndices){
      if(!Number.isInteger(t)||t<0||t>=part.indices.length/3||claimed.has(t))throw new Error(`Invalid/overlapping face partition in ${part.name}`);
      const face=part.indices.slice(t*3,t*3+3);if(face.some(i=>!allowed.has(i)))throw new Error(`Face outside partition source in ${part.name}`);
      claimed.add(t);indices.push(...face);
    }
    entry(spec,indices);
  }
  for(const [first,allowed] of sourceVertices){
    let count=0;for(let t=0;t<part.indices.length/3;t++)if(allowed.has(part.indices[t*3])){if(!claimed.has(t))throw new Error(`Missing face in ${part.name} partition`);count++;}
    if(count*3!==byFirst.get(first).indices.length)throw new Error(`Partition size mismatch in ${part.name}`);
  }
  for(const c of cc){
    const first=Math.min(...c.ids);if(sources.has(first))continue;
    const spec=plain.get(first);
    if(spec)entry(spec,c.indices);
    else {if(part.name!=='Fuz')throw new Error(`Uncataloged component in ${part.name}`);remaining.push(...c.indices);}
  }
  if(entries.length!==specs.length)throw new Error(`Catalog geometry count changed for ${part.name}`);
  return {entries:entries.sort((a,b)=>a.spec.component-b.spec.component),remaining};
}
