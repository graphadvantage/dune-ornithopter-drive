import assert from 'node:assert/strict';
import test from 'node:test';
import {pilotRunner} from './kinematics-harness.mjs';
function storage(){
  const records=new Map();
  return {records,writes:0,get length(){return records.size;},key:index=>[...records.keys()][index]??null,
    getItem:key=>records.get(key)??null,setItem(key,value){this.writes++;records.set(key,value);},removeItem:key=>records.delete(key)};
}
function app(localStorage){
  const queue=new Map(),points=[];let id=0,executed=0;
  const runtime={localStorage,setTimeout:fn=>{queue.set(++id,fn);return id;},clearTimeout:key=>queue.delete(key)};
  const runner=pilotRunner(runtime,(point,settled)=>points.push({point,settled}));
  return {runner,points,get executed(){return executed;},drain(){let limit=0;while(queue.size){assert.ok(++limit<100000);const [key,fn]=queue.entries().next().value;queue.delete(key);executed++;fn();}}};
}
test('persisted flight limits and exact operating points survive a reload and return by immediate lookup',()=>{
  const local=storage(),first=app(local),input=[.05,0,null,1,340];
  first.runner.request(input);first.drain();
  const expected=first.points.at(-1).point;
  first.runner.dispose();
  assert.equal(local.records.size,1);
  const [key,text]=[...local.records][0],record=JSON.parse(text);
  assert.ok(key.startsWith('dune-ornithopter-drive:power-curves:v1:'));
  assert.ok(record.data.topSpeeds.length>0);assert.ok(record.data.solutions.length>0);
  const reloaded=app(local);reloaded.runner.request(input);
  assert.equal(reloaded.executed,0,'A cache hit must not run numerical tasks');
  assert.equal(reloaded.points.length,1);assert.equal(reloaded.points[0].settled,true);
  assert.deepEqual(structuredClone(reloaded.points[0].point),structuredClone(expected));
  reloaded.runner.request([-.05,0,null,1,340]);
  assert.equal(reloaded.executed,0,'Reverse reuses the same canonical curve and operating point');
  assert.equal(reloaded.points.at(-1).point.forwardSpeedMps,-expected.forwardSpeedMps);
  reloaded.runner.dispose();
});
test('a mismatched model signature or invalid cache schema causes a safe cache miss',()=>{
  for(const corrupt of [record=>({...record,signature:record.signature+1}),record=>({...record,data:{...record.data,schema:999}})]){
    const local=storage(),prime=app(local);prime.runner.request([0,0,null,1,340]);prime.drain();prime.runner.dispose();
    const [key,text]=[...local.records][0];local.records.set(key,JSON.stringify(corrupt(JSON.parse(text))));
    const fresh=app(local);fresh.runner.request([0,0,null,1,340]);assert.equal(fresh.points.length,0);
    fresh.drain();assert.equal(fresh.points.at(-1).point.loadFraction,1);fresh.runner.dispose();
  }
});
test('unavailable storage, malformed JSON, and quota failures do not break the solver',()=>{
  for(const local of [undefined,{getItem(){throw Error('denied');},setItem(){throw Error('denied');}},
    {getItem:()=>'{broken',setItem(){throw Error('quota');},length:0}]){
    const view=app(local);view.runner.request([0,0,null,1,340]);view.drain();
    assert.equal(view.points.at(-1).point.loadFraction,1);view.runner.dispose();
  }
});
