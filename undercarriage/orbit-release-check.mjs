// Exercise the real vendored controller against a small event target, not a
// browser automation shim. No application pose or camera settings are changed.
import assert from 'node:assert/strict';
import * as THREE from '../wing-root/vendor/three.module.js';
import {OrbitControls} from '../wing-root/vendor/OrbitControls.js';
class Target{
  listeners=new Map();
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type,props={}){const e={type,target:this,preventDefault(){},...props};for(const fn of [...(this.listeners.get(type)||[])])fn(e);}
}
function fixture(){
  const view=new Target(),doc=new Target();doc.defaultView=view;doc.hidden=false;doc.visibilityState='visible';
  const canvas=new Target();Object.assign(canvas,{style:{},clientWidth:800,clientHeight:600,ownerDocument:doc,captured:new Set(),getRootNode:()=>doc,getBoundingClientRect:()=>({left:0,top:0,width:800,height:600})});
  canvas.setPointerCapture=id=>canvas.captured.add(id);canvas.hasPointerCapture=id=>canvas.captured.has(id);
  canvas.releasePointerCapture=id=>{if(canvas.failRelease){const e=new Error('Pointer already inactive');e.name='NotFoundError';throw e;}canvas.captured.delete(id);};
  const camera=new THREE.PerspectiveCamera(34,4/3,.01,100);camera.position.set(0,2,8);
  const controls=new OrbitControls(camera,canvas);controls.enableDamping=false;
  let ends=0;controls.addEventListener('end',()=>ends++);
  const event=(extra={})=>({pointerId:1,pointerType:'mouse',button:0,buttons:1,clientX:100,clientY:100,pageX:100,pageY:100,...extra});
  const begin=()=>{canvas.emit('pointerdown',event());canvas.emit('pointermove',event({clientX:140,pageX:140,clientY:120,pageY:120}));};
  const at=()=>[...camera.position.toArray(),...camera.quaternion.toArray(),...controls.target.toArray()];
  const hoverStable=()=>{const before=at();canvas.emit('pointermove',event({buttons:0,clientX:260,pageX:260,clientY:230,pageY:230}));assert.deepEqual(at(),before,'Released pointer still moves the camera');};
  return {view,doc,canvas,camera,controls,event,begin,at,hoverStable,get ends(){return ends;}};
}
const tests={
  'normal release and repeat drag':f=>{f.begin();f.canvas.emit('pointerup',f.event({buttons:0}));f.hoverStable();assert.equal(f.ends,1);f.begin();f.canvas.emit('pointerup',f.event({buttons:0}));f.hoverStable();assert.equal(f.ends,2);assert.equal(f.canvas.captured.size,0);},
  'missed release recovered by buttons=0':f=>{f.begin();f.hoverStable();assert.equal(f.ends,1);},
  'unexpected capture loss':f=>{f.begin();f.canvas.captured.clear();f.canvas.emit('lostpointercapture',f.event());f.hoverStable();assert.equal(f.ends,1);},
  'stale capture-loss notification after recapture':f=>{f.begin();f.canvas.emit('lostpointercapture',f.event());const before=f.at();f.canvas.emit('pointermove',f.event({clientX:170,pageX:170}));assert.notDeepEqual(f.at(),before);assert.equal(f.ends,0);f.canvas.emit('pointerup',f.event({buttons:0}));f.hoverStable();assert.equal(f.ends,1);},
  'window release outside canvas':f=>{f.begin();f.view.emit('pointerup',f.event({buttons:0}));f.hoverStable();assert.equal(f.ends,1);assert.equal(f.canvas.captured.size,0);},
  'window focus loss':f=>{f.begin();f.view.emit('blur');f.hoverStable();assert.equal(f.ends,1);assert.equal(f.canvas.captured.size,0);},
  'hidden document':f=>{f.begin();f.doc.hidden=true;f.doc.visibilityState='hidden';f.doc.emit('visibilitychange');f.hoverStable();assert.equal(f.ends,1);},
  'duplicate pointer down does not strand a pointer':f=>{f.begin();f.canvas.emit('pointerdown',f.event());f.canvas.emit('pointerup',f.event({buttons:0}));f.hoverStable();assert.equal(f.canvas.captured.size,0);},
  'inactive capture cannot interrupt cleanup':f=>{f.begin();f.canvas.failRelease=true;f.canvas.emit('pointerup',f.event({buttons:0}));f.hoverStable();assert.equal(f.ends,1);},
  'pointer cancellation':f=>{f.begin();f.canvas.emit('pointercancel',f.event({buttons:0}));f.hoverStable();assert.equal(f.ends,1);},
  'two-finger handoff releases both captures':f=>{
    const touch=id=>f.event({pointerId:id,pointerType:'touch',clientX:100*id,pageX:100*id});
    f.canvas.emit('pointerdown',touch(1));f.canvas.emit('pointerdown',touch(2));
    f.canvas.emit('pointerup',{...touch(1),buttons:0});f.canvas.emit('pointermove',{...touch(2),pageX:220,clientX:220});
    f.canvas.emit('pointerup',{...touch(2),buttons:0});assert.equal(f.canvas.captured.size,0);f.hoverStable();
  },
  'dispose releases capture and external listeners':f=>{f.begin();f.controls.dispose();assert.equal(f.canvas.captured.size,0);for(const type of ['pointerup','pointercancel','blur'])assert.equal(f.view.listeners.get(type)?.size||0,0);assert.equal(f.doc.listeners.get('visibilitychange')?.size||0,0);f.hoverStable();},
};
let failures=0;
for(const [name,run] of Object.entries(tests)){
  const f=fixture();try{run(f);console.log('PASS:',name);}catch(e){failures++;console.log('FAIL:',name,'—',e.message.split('\n')[0]);}finally{f.controls.dispose();}
}
assert.equal(failures,0,`${failures} OrbitControls release regressions`);
