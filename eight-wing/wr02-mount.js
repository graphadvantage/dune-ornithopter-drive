import * as THREE from '../wing-root/vendor/three.module.js';
import { authoredProfile } from './authored-profile.js';

const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// Add an exact section at the existing pivot before applying the thickness
// correction, so interpolation cannot shift the authored thrust faces there.
function splitPivotSection(source,pin){
  const positions=[],normals=[],uv=[],indices=[];
  for(let i=0;i<source.indices.length;i+=3){
    const tri=source.indices.slice(i,i+3).map(k=>[...source.positions.slice(k*3,k*3+3),...source.normals.slice(k*3,k*3+3),...source.uv.slice(k*2,k*2+2)]);
    for(const sign of [-1,1]){
      const poly=[];for(let j=0;j<3;j++){const a=tri[j],b=tri[(j+1)%3],da=sign*(a[0]-pin),db=sign*(b[0]-pin);if(da>=0)poly.push(a);if((da>=0)!==(db>=0))poly.push(mix(a,b,da/(da-db)));}
      for(let j=1;j<poly.length-1;j++)for(const v of [poly[0],poly[j],poly[j+1]]){indices.push(positions.length/3);positions.push(...v.slice(0,3));normals.push(...v.slice(3,6));uv.push(...v.slice(6,8));}
    }
  }
  return {...source,positions,normals,uv,indices};
}

// Existing fold pin needs a real bore through the authored moving eye. The
// exterior X/Z silhouette stays authored; only this internal cylinder is cut.
function pinBore(source,pin,radius,half){
  const count=64,d=radius*Math.cos(Math.PI/count),polygons=[];
  function plane(poly,nx,nz,inside){const out=[];for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=nx*(a[0]-pin)+nz*a[2]-d,db=nx*(b[0]-pin)+nz*b[2]-d,ka=inside?da<=0:da>=0,kb=inside?db<=0:db>=0;
    if(ka)out.push(a);if(ka!==kb)out.push(mix(a,b,da/(da-db)));
  }return out;}
  for(let i=0;i<source.indices.length;i+=3){let poly=source.indices.slice(i,i+3).map(k=>[...source.positions.slice(k*3,k*3+3),...source.normals.slice(k*3,k*3+3),...source.uv.slice(k*2,k*2+2)]);
    for(let j=0;j<count&&poly.length>=3;j++){
      const a=(j+.5)*Math.PI*2/count,nx=Math.cos(a),nz=Math.sin(a),outside=plane(poly,nx,nz,false);if(outside.length>=3)polygons.push(outside);poly=plane(poly,nx,nz,true);
    }
  }
  const positions=[],normals=[],uv=[],indices=[];
  function emit(tri){const a=new THREE.Vector3(...tri[0]),b=new THREE.Vector3(...tri[1]),c=new THREE.Vector3(...tri[2]);if(b.sub(a).cross(c.sub(a)).lengthSq()<1e-20)return;for(const v of tri){indices.push(positions.length/3);positions.push(...v.slice(0,3));normals.push(...v.slice(3,6));uv.push(...v.slice(6,8));}}
  for(const poly of polygons)for(let j=1;j<poly.length-1;j++)emit([poly[0],poly[j],poly[j+1]]);
  for(let j=0;j<count;j++){
    const a=j*Math.PI*2/count,b=(j+1)*Math.PI*2/count,mid=(a+b)/2,n=[-Math.cos(mid),0,-Math.sin(mid)],at=(t,y)=>[pin+radius*Math.cos(t),y,radius*Math.sin(t),...n,source.uv[0],source.uv[1]];
    emit([at(a,-half),at(a,half),at(b,-half)]);emit([at(b,-half),at(a,half),at(b,half)]);
  }
  return {...source,positions,normals,uv,indices};
}

export function prepareWr02Mount(compiled,parts,bladeProfile,inverse,baseY,camber,half){
  const main=parts.find(p=>p.positions.length>900),profile=authoredProfile([main],{findSlot:false});
  let wingLow=Infinity,wingHigh=-Infinity;
  for(let i=0;i<=80;i++){
    const x=bladeProfile.min+(profile.max-bladeProfile.min)*i/80,s=bladeProfile.section(x).intervals[0];
    for(let j=0;j<=64;j++){const u=j/64,z=s[0]+(s[1]-s[0])*u,mid=baseY(x)+camber(x,z),h=half(inverse(x),u);wingLow=Math.min(wingLow,mid-h);wingHigh=Math.max(wingHigh,mid+h);}
  }
  const bladeYs=bladeProfile.vertices.map(p=>p[1]),sourceLow=Math.min(...bladeYs),sourceHigh=Math.max(...bladeYs),pin=.74,jointEnd=pin+.215;
  // Expand the blade band only. Distances above/below it remain authored, so
  // the raised cap, scallops, channels, ribs and stand-off are not flattened.
  const dilate=y=>y<sourceLow?wingLow+y-sourceLow:y>sourceHigh?wingHigh+y-sourceHigh:wingLow+(y-sourceLow)/(sourceHigh-sourceLow)*(wingHigh-wingLow);
  const hingeSource=profile.section(pin).segments.flat().map(p=>p[0]),hingeLow=Math.min(...hingeSource),hingeHigh=Math.max(...hingeSource),hingeYs=hingeSource.map(dilate);
  const jointHalf=(Math.max(...hingeYs)-Math.min(...hingeYs))/2;
  const correctedYs=parts.flatMap(part=>part.positions.filter((y,i)=>i%3===1&&part.positions[i-1]>jointEnd).map(dilate));
  const correctedLow=Math.min(-jointHalf,...correctedYs),correctedHigh=Math.max(jointHalf,...correctedYs);
  function yAt(x,y,z){
    // One affine transform through the eye keeps the authored bevels and
    // tongue surfaces intact. Do not normalize each surface point separately.
    const eye=-jointHalf+(y-hingeLow)/(hingeHigh-hingeLow)*(2*jointHalf);
    const u=THREE.MathUtils.clamp((x-pin-.015)/.10,0,1),t=u*u*(3-2*u);
    return THREE.MathUtils.clamp(eye*(1-t)+dilate(y)*t,correctedLow,correctedHigh);
  }
  const sideWidth=.025;
  function widenZ(x,z){
    const t=THREE.MathUtils.clamp((x-jointEnd)/.2,0,1),add=sideWidth*t*t*(3-2*t);if(!add)return z;
    const [left,right]=profile.section(x).intervals[0];return left-add+(z-left)*(1+add/Math.max(.02,right-left));
  }
  function originalZ(x,z){
    const t=THREE.MathUtils.clamp((x-jointEnd)/.2,0,1),add=sideWidth*t*t*(3-2*t);if(!add)return z;
    const [left,right]=profile.section(x).intervals[0];return left+(z-left+add)/(1+add/Math.max(.02,right-left));
  }
  const result=[];
  for(const part of parts){
    const source=part===main?splitPivotSection(part,pin):part;
    const positions=[];for(let i=0;i<source.positions.length;i+=3){const [x,y,z]=source.positions.slice(i,i+3);positions.push(x,yAt(x,y,z),widenZ(x,z));}
    let mapped={...source,positions};
    if(part===main)mapped=pinBore(mapped,pin,.0595,jointHalf);
    result.push({...mapped,mountBody:part===main});
  }
  const ys=result.flatMap(p=>p.positions.filter((v,i)=>i%3===1));
  const aperture={low:wingLow-.0015,high:wingHigh+.0015,entry:bladeProfile.min-.06,wingLow,wingHigh,outerLow:Math.min(...ys),outerHigh:Math.max(...ys),wall:.006,sourceLow,sourceHigh};
  function envelopeAt(x,z){const sourceZ=originalZ(x,z),h=profile.height(x,sourceZ);return [yAt(x,h.mid-h.half,sourceZ),yAt(x,h.mid+h.half,sourceZ)];}
  return {parts:result,profile,aperture,jointHalf,jointEnd,dilate,yAt,envelopeAt,widenZ,originalZ,sideWidth,surfaceCentre:(x,z)=>baseY(x)+camber(x,z)};
}
