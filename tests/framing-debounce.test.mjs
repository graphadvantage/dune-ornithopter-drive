import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('const createFramingCenterDebounce ='),html.indexOf('// End framing center debounce.'));
const factory=vm.runInNewContext(source+'\ncreateFramingCenterDebounce;');
const state={inputEpoch:0,settingsKey:'hover',lastInputAt:0,lastSolutionAt:0,settled:true,now:0};
test('unchanged solver results and settled animation frames never recenter again',()=>{
  const shouldCenter=factory();assert.equal(shouldCenter({...state,force:true}),true);
  for(let now=20;now<20000;now+=20)assert.equal(shouldCenter({...state,now}),false);
});
test('slider bursts center once after 300 ms of quiet and once after a changed final solution',()=>{
  const shouldCenter=factory();shouldCenter({...state,force:true});
  let input={...state,settled:false,settingsKey:'provisional'};
  for(let i=1;i<=5;i++){
    input={...input,inputEpoch:i,lastInputAt:i*100,now:i*100};
    assert.equal(shouldCenter(input),false);
  }
  assert.equal(shouldCenter({...input,now:799}),false);
  assert.equal(shouldCenter({...input,now:800}),true);
  assert.equal(shouldCenter({...input,now:900,settingsKey:'intermediate'}),false);
  const final={...input,settingsKey:'final',lastSolutionAt:1000,settled:true};
  assert.equal(shouldCenter({...final,now:1299}),false);
  assert.equal(shouldCenter({...final,now:1300}),true);
  for(let now=1320;now<5000;now+=20)assert.equal(shouldCenter({...final,now}),false);
});
test('a fast cached result needs just one center after the input settles',()=>{
  const shouldCenter=factory();shouldCenter({...state,force:true});
  const cached={...state,inputEpoch:1,settingsKey:'cached',lastInputAt:100,lastSolutionAt:100};
  assert.equal(shouldCenter({...cached,now:399}),false);
  assert.equal(shouldCenter({...cached,now:400}),true);
  assert.equal(shouldCenter({...cached,now:10000}),false);
});
