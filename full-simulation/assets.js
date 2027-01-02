import * as THREE from '../wing-root/vendor/three.module.js';
const base=new URL('../meshes/eight-wing/',import.meta.url);
export async function loadAssets(onProgress=()=>{}){
  async function json(path){const response=await fetch(path);if(!response.ok)throw new Error(`Missing local asset: ${path}`);return response.json();}
  const [data,reference,catalog,baseline,flight,cargo]=await Promise.all([
    json(new URL('airframe.json',base)),json(new URL('authored-wing.json',base)),
    json(new URL('../eight-wing/catalog/undercarriage.json',import.meta.url)),
    ...['zero-base','flight','cargo-drop'].map(name=>json(new URL(`../undercarriage/poses/${name}.json`,import.meta.url)))
  ]);
  onProgress('Loading airframe textures…');
  const specifications={fuz:['Base_Color','Normal','Roughness','Metallic','Mixed_AO'],int:['Base_Color','Normal','Roughness','Metallic'],glass:['Base_Color','Roughness','Metallic','Opacity','Emissive']},materials={};
  await Promise.all(Object.entries(specifications).map(async([name,maps])=>{
    const textures={};await Promise.all(maps.map(async map=>{
      const url=new URL(`PBR/${name}_${map}.jpg`,base),response=await fetch(url);
      if(!response.ok)throw new Error(`Missing texture: ${url.pathname}`);
      const blob=await response.blob();let texture;
      if(typeof createImageBitmap==='function'){
        const image=await createImageBitmap(blob,{imageOrientation:'flipY'});texture=new THREE.Texture(image);texture.flipY=false;texture.needsUpdate=true;
      }else{
        const objectURL=URL.createObjectURL(blob);try{texture=await new THREE.TextureLoader().loadAsync(objectURL);}finally{URL.revokeObjectURL(objectURL);}
      }
      texture.colorSpace=/Base_Color|Emissive/.test(map)?THREE.SRGBColorSpace:THREE.NoColorSpace;texture.anisotropy=8;textures[map]=texture;
    }));
    const glass=name==='glass';materials[name]=new THREE.MeshStandardMaterial({map:textures.Base_Color,
      ...(textures.Normal?{normalMap:textures.Normal}:{}),...(textures.Mixed_AO?{aoMap:textures.Mixed_AO}:{}),
      roughnessMap:textures.Roughness,metalnessMap:textures.Metallic,metalness:1,roughness:1,normalScale:new THREE.Vector2(.7,.7),
      ...(glass?{alphaMap:textures.Opacity,transparent:true,opacity:.68,depthWrite:false,side:THREE.DoubleSide,emissive:0xffffff,emissiveMap:textures.Emissive,emissiveIntensity:.2}:{})});
  }));
  reference.materials=materials;onProgress('Building eight WR-02 wings…');return {data,reference,catalog,baseline,flight,cargo};
}
