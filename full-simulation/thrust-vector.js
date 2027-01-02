import * as THREE from '../wing-root/vendor/three.module.js';

// Cycle-averaged resultant of the existing jet forces, in kilograms-force.
// Aircraft coordinates: +X right, +Y up, -Z forward. Aerodynamic wing lift,
// drag and gravity are separate forces, not additional engine thrust.
export function totalJetThrust(point,{tipJetsActive=true}={}){
  const bodyAlong=point.bodyJetKg*Math.sin(THREE.MathUtils.degToRad(point.jetTiltDeg));
  return new THREE.Vector3(point.tail.sideKg,
    point.bodyLiftKg+point.tail.upKg+(tipJetsActive?point.tipLiftTotalKg:0),
    -(bodyAlong+point.tail.forwardKg+(tipJetsActive?point.tipThrustTotalKg:0)));
}
// Match the project's established arrow convention: reaction delivered to air,
// equal and opposite to the combined thrust acting on the aircraft.
export function thrustOnAir(point,options){return totalJetThrust(point,options).negate();}
function label(text,color){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
  const context=canvas.getContext('2d');context.font='600 72px system-ui';context.textAlign='center';context.textBaseline='middle';context.fillStyle=color;context.fillText(text,128,64);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,toneMapped:false}));sprite.scale.set(.85,.425,1);return sprite;
}
// An independent, bounded 3D inset: it has no scene geometry in the aircraft's
// world and cannot intersect it or influence framing, controls or articulation.
export function createThrustInset(canvas,value,components){
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1.65,1.65,1.65,-1.65,.1,20);
  scene.add(new THREE.HemisphereLight(0xffffff,0x718599,3));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(2,3,4);scene.add(light);
  for(const [axis,color,text,position] of [
    [new THREE.Vector3(1,0,0),0xdc2626,'+X',[1.18,0,0]],
    [new THREE.Vector3(0,1,0),0x16a34a,'+Y',[0,1.28,0]],
    [new THREE.Vector3(0,0,-1),0x2563eb,'−Z',[0,0,-1.22]]
  ]){
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([axis.clone().multiplyScalar(-.75),axis.clone().multiplyScalar(.95)]),new THREE.LineBasicMaterial({color,transparent:true,opacity:.5}));scene.add(line);
    const arrow=new THREE.ArrowHelper(axis,new THREE.Vector3(),.95,color,.1,.06);scene.add(arrow);
    const tag=label(text,`#${color.toString(16)}`);tag.position.set(...position);scene.add(tag);
  }
  const vector=new THREE.Group(),material=new THREE.MeshStandardMaterial({color:0xf59e0b,metalness:.2,roughness:.4});
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.78,16),material);shaft.position.y=.39;vector.add(shaft);
  const head=new THREE.Mesh(new THREE.ConeGeometry(.14,.3,20),material);head.position.y=.93;vector.add(head);scene.add(vector);
  const origin=new THREE.Mesh(new THREE.SphereGeometry(.065,12,8),new THREE.MeshStandardMaterial({color:0x475569}));scene.add(origin);
  const y=new THREE.Vector3(0,1,0),rotation=new THREE.Quaternion();let width=0,height=0;
  function render(force,mainCamera,aircraft){
    const rect=canvas.getBoundingClientRect();if(rect.width<=0||rect.height<=0)return;
    if(width!==rect.width||height!==rect.height){width=rect.width;height=rect.height;renderer.setSize(width,height,false);camera.left=-1.65*width/height;camera.right=1.65*width/height;camera.updateProjectionMatrix();}
    // Rotate the entire inset with the same view of the aircraft, while its
    // normalized arrow remains inside the inset at every force magnitude.
    aircraft.getWorldQuaternion(rotation);scene.quaternion.copy(rotation);
    const magnitude=force.length();vector.visible=magnitude>1e-8;
    if(vector.visible)vector.quaternion.setFromUnitVectors(y,force.clone().divideScalar(magnitude));
    mainCamera.getWorldQuaternion(camera.quaternion);camera.position.set(0,0,5).applyQuaternion(camera.quaternion);
    value.textContent=`${magnitude.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})} kg`;
    const signed=n=>`${Math.abs(n)<.05?'':n>0?'+':'−'}${Math.abs(n).toFixed(1)}`;
    components.textContent=`X ${signed(force.x)} · Y ${signed(force.y)} · Z ${signed(force.z)} kg`;
    renderer.render(scene,camera);
  }
  return {render};
}
