import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {pilotRunner,pilotMathRuntime} from './kinematics-harness.mjs';
function setup(useWorker,prewarm=false){
  let nextId=0,source='',worker,revoked=false;
  const timers=new Map(),points=[];
  const schedule=fn=>{timers.set(++nextId,fn);return nextId;};
  const runtime={setTimeout:schedule,clearTimeout:id=>timers.delete(id)};
  if(useWorker){
    runtime.Blob=class{constructor(parts){source=parts.join('');}};
    runtime.URL={createObjectURL:()=> 'blob:pilot-test',revokeObjectURL:()=>{revoked=true;}};
    runtime.Worker=class{
      constructor(){
        worker=this;this.ids=new Set();this.alive=true;
        const self={postMessage:data=>{if(this.alive)this.onmessage?.({data});}};
        const context={THREE:pilotMathRuntime,self,setTimeout:fn=>{if(!this.alive)return 0;const id=schedule(fn);this.ids.add(id);return id;},clearTimeout:id=>timers.delete(id)};
        vm.runInNewContext(source.replace(/^import[^\n]+\n/,''),context);this.self=self;
      }
      postMessage(data){this.self.onmessage({data});}
      terminate(){this.alive=false;for(const id of this.ids)timers.delete(id);}
    };
  }
  const runner=pilotRunner(runtime,point=>points.push({...point}),prewarm);
  return {runner,points,get source(){return source;},get worker(){return worker;},get revoked(){return revoked;},
    runOne(){const task=timers.entries().next().value;if(!task)return false;timers.delete(task[0]);task[1]();return true;},
    drain(){let count=0;while(timers.size){assert.ok(++count<100000);const [id,fn]=timers.entries().next().value;timers.delete(id);fn();}},get pending(){return timers.size;}};
}
test('module worker runs the same untouched model and pilot kernel as the cooperative fallback',()=>{
  const fallback=setup(false),worker=setup(true),input=[.01,0,null,1,340];
  fallback.runner.request(input);worker.runner.request(input);
  fallback.drain();worker.drain();
  // The harness and worker use algebraically equal rotations that differ in the last bits.
  const close=(a,b,path)=>{
    if(typeof a==='number'&&Number.isFinite(a))return assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a)),`${path}: ${a} vs ${b}`);
    if(a===null||typeof a!=='object')return assert.equal(a,b,path);
    assert.deepEqual(Object.keys(a),Object.keys(b),path);for(const key of Object.keys(a))close(a[key],b[key],`${path}.${key}`);
  };
  close(worker.points,fallback.points,'points');
  assert.ok(worker.source.includes('const computeKinematics ='));
  fallback.runner.dispose();worker.runner.dispose();assert.equal(worker.revoked,true);
});
test('new pilot inputs cancel obsolete jobs; disposal suppresses pending results',()=>{
  for(const useWorker of [false,true]){
    const app=setup(useWorker);
    app.runner.request([1,0,null,10,340]);app.runner.request([0,0,null,1,340]);app.drain();
    assert.equal(app.points.length,1);assert.equal(app.points[0].loadFraction,1);assert.equal(app.points[0].forwardSpeedMps,0);
    app.runner.request([1,1,null,10,340]);app.runner.dispose();app.drain();assert.equal(app.points.length,1);
  }
});
test('worker failure falls back to the same cancelable solver',()=>{
  const app=setup(true);app.runner.request([0,0,null,1,340]);app.worker.onerror({preventDefault(){}});app.drain();
  assert.equal(app.points.length,1);assert.equal(app.points[0].loadFraction,1);app.runner.dispose();
});

test('forward, climb and descent limits are all prepared in the background',()=>{
  const app=setup(true,true),sent=[],post=app.worker.self.postMessage;
  app.worker.self.postMessage=data=>{sent.push(JSON.stringify(data));post(data);};
  app.runner.request([0,0,null,1,340]);app.drain();app.runner.dispose();
  for(const direction of ['[1,0,1,340]','[0,1,1,340]','[0,-1,1,340]'])assert.ok(sent.some(text=>text.includes(direction)),direction);
});
test('background limit warming never publishes flight points and a new input interrupts it',()=>{
  const app=setup(true,true);app.runner.request([0,0,null,1,340]);
  let count=0;while(!app.points.length){assert.ok(++count<10000);app.runOne();}
  assert.equal(app.points.length,1);assert.ok(app.pending>0);
  app.runOne();assert.equal(app.points.length,1);
  app.runner.request([0,0,0,1,340]);app.drain();
  assert.equal(app.points.length,2);assert.equal(app.points.at(-1).frequencyHz,0);
  app.runner.dispose();
});
