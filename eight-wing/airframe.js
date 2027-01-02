import * as THREE from '../wing-root/vendor/three.module.js';

const assetBase=new URL('../meshes/eight-wing/',import.meta.url);
function meshParts(parts,materials,name){
  const group=new THREE.Group();group.name=name;
  for(const part of parts){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(part.normals,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(part.uv,2));
    geometry.setAttribute('uv1',geometry.attributes.uv);geometry.setIndex(part.indices);
    const mesh=new THREE.Mesh(geometry,materials[part.material]);mesh.name=part.name;
    mesh.castShadow=part.material!=='glass';mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}
export async function loadAirframe() {
  const response=await fetch(new URL('airframe.json',assetBase),{cache:'no-store'});
  if(!response.ok)throw new Error('Airframe assets missing. Run python3 eight-wing/tools/prepare-assets.py');
  const data=await response.json(),loader=new THREE.TextureLoader();
  const specifications={fuz:['Base_Color','Normal','Roughness','Metallic','Mixed_AO'],int:['Base_Color','Normal','Roughness','Metallic'],glass:['Base_Color','Roughness','Metallic','Opacity','Emissive']};
  const materials={};
  await Promise.all(Object.entries(specifications).map(async([name,maps])=>{
    const textures={};
    await Promise.all(maps.map(async map=>{
      const texture=await loader.loadAsync(new URL(`PBR/${name}_${map}.jpg`,assetBase).href);
      texture.colorSpace=/Base_Color|Emissive/.test(map)?THREE.SRGBColorSpace:THREE.NoColorSpace;
      texture.anisotropy=8;textures[map]=texture;
    }));
    const glass=name==='glass';
    materials[name]=new THREE.MeshStandardMaterial({map:textures.Base_Color,
      ...(textures.Normal?{normalMap:textures.Normal}:{}),...(textures.Mixed_AO?{aoMap:textures.Mixed_AO}:{}),
      roughnessMap:textures.Roughness,metalnessMap:textures.Metallic,
      metalness:1,roughness:1,normalScale:new THREE.Vector2(.7,.7),
      ...(glass?{alphaMap:textures.Opacity,transparent:true,opacity:.68,depthWrite:false,side:THREE.DoubleSide,
        emissive:0xffffff,emissiveMap:textures.Emissive,emissiveIntensity:.2}:{} )});
  }));
  const group=meshParts(data.parts,materials,'Purchased airframe — original wings removed');
  const referenceResponse=await fetch(new URL('authored-wing.json',assetBase),{cache:'no-store'});
  if(!referenceResponse.ok)throw new Error('Comparison asset missing. Run python3 eight-wing/tools/prepare-assets.py');
  const reference=await referenceResponse.json();
  const authoredWing={group:meshParts(reference.parts,materials,'Authored wing + root / rotor003'),metadata:reference.metadata,bladeParts:reference.bladeParts,mountParts:reference.mountParts,rootParts:reference.rootParts,materials};
  return {group,metadata:data.metadata,authoredWing};
}
