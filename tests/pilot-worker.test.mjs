import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {pilotRunner,pilotMathRuntime} from './kinematics-harness.mjs';
function setup(useWorker){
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
  const runner=pilotRunner(runtime,point=>points.push({...point}));
  return {runner,points,get source(){return source;},get worker(){return worker;},get revoked(){return revoked;},
    drain(){let count=0;while(timers.size){assert.ok(++count<5000);const [id,fn]=timers.entries().next().value;timers.delete(id);fn();}},get pending(){return timers.size;}};
}
test('module worker runs the same untouched model and pilot kernel as the cooperative fallback',()=>{
  const fallback=setup(false),worker=setup(true),input=[.01,0,null,1,340];
  fallback.runner.request(input);worker.runner.request(input);
  fallback.drain();worker.drain();
  assert.deepEqual(worker.points,fallback.points);
  assert.ok(worker.source.includes('const computeKinematics ='));
  fallback.runner.dispose();worker.runner.dispose();assert.equal(worker.revoked,true);
});
test('new pilot inputs cancel obsolete jobs; disposal suppresses pending results',()=>{
  for(const useWorker of [false,true]){
    const app=setup(useWorker);
    app.runner.request([1,0,null,10,340]);app.runner.request([0,0,null,1,340]);app.drain();
    assert.equal(app.points.length,1);assert.equal(app.points[0].frequencyHz,8);assert.equal(app.points[0].forwardSpeedMps,0);
    app.runner.request([1,1,null,10,340]);app.runner.dispose();app.drain();assert.equal(app.points.length,1);
  }
});
test('worker failure falls back to the same cancelable solver',()=>{
  const app=setup(true);app.runner.request([0,0,null,1,340]);app.worker.onerror({preventDefault(){}});app.drain();
  assert.equal(app.points.length,1);assert.equal(app.points[0].frequencyHz,8);app.runner.dispose();
});
