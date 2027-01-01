import * as THREE from '../wing-root/vendor/three.module.js';
import { rootMount } from '../wing-root/structure.js';
import { fitWr02ToAuthored } from './wr02.js?v=user-stow-preset-26';
import { authoredFrame } from './authored-frame.js';

function label(text,height=.625){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),font='500 30px system-ui, sans-serif';
  ctx.font=font;canvas.width=Math.max(70,Math.ceil(ctx.measureText(text).width)+36);canvas.height=80;
  ctx.fillStyle='rgba(249,249,243,0.95)';ctx.fillRect(0,0,canvas.width,80);
  ctx.fillStyle='#334b3e';ctx.font=font;ctx.textBaseline='middle';ctx.fillText(text,18,40);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,toneMapped:false}));
  sprite.scale.set(canvas.width/80*height,height,1);sprite.renderOrder=10;return sprite;
}

export function createComparison(authored,compiled,vehicle,floor,calibration){
  const group=new THREE.Group();group.name='True-scale wing comparison';
  const span=Math.max(authored.metadata.ballToTipM,rootMount.pinReach+10);
  const z=new THREE.Box3().setFromObject(vehicle).max.z+3;
  const x=-span/2,y=floor+.85;
  const source=authored.group;
  // Display and WR-02 use the same level reference frame.
  source.quaternion.copy(authoredFrame(authored.bladeParts).quaternion);
  source.position.set(x,y,z);group.add(source);
  function designCopy(name,at){
    const copy=new THREE.Group();copy.name=name;copy.position.set(x,y,at);group.add(copy);
    for(const batch of compiled.batches){
      // Independent buffers/materials let WR-02 evolve without changing WR-01.
      const mesh=new THREE.Mesh(batch.geometry.clone(),batch.material.clone());mesh.position.x=rootMount.pinReach;
      mesh.castShadow=mesh.receiveShadow=true;copy.add(mesh);
    }
    return copy;
  }
  const approved=designCopy('WR-01 comparison / static deployed wing',z+2.25);
  const wr02=designCopy('WR-02 / independent design copy',z+4.5);
  const wr02Dimensions=fitWr02ToAuthored(wr02,compiled,authored);
  for(const [text,at] of [['AUTHORED / OBJ',[x-2.7,y+.3,z]],['OUR WING / WR-01',[x-2.7,y+.3,z+2.25]],['WR-02',[x-2.7,y+.3,z+4.5]]]){
    const sprite=label(text);sprite.position.set(...at);group.add(sprite);
  }
  const points=[];
  for(let tick=0;tick<=calibration.length(span);tick+=5){
    const at=x+tick/calibration.metresPerUnit;
    points.push(new THREE.Vector3(at,y-.12,z+.75),new THREE.Vector3(at,y-.12,z+1.1));
    const tag=label(`${tick} m`,.32);tag.position.set(at,y,z+1.35);group.add(tag);
  }
  points.push(new THREE.Vector3(x,y-.12,z+.9),new THREE.Vector3(x+span,y-.12,z+.9));
  const ruler=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x8a9b89,transparent:true,opacity:.65}));group.add(ruler);
  group.updateMatrixWorld(true);
  const bounds=()=>{
    const box=new THREE.Box3().setFromObject(source).union(new THREE.Box3().setFromObject(approved)).union(new THREE.Box3().setFromObject(wr02));
    const scale=group.getWorldScale(new THREE.Vector3()).x;
    box.min.x-=5*scale;box.min.z-=.7*scale;box.max.z+=.7*scale;return box;
  };
  return {group,source,approved,wr02,wr02Dimensions,bounds};
}
