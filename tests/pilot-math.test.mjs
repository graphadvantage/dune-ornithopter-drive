import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {model,rotate} from './kinematics-harness.mjs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('dependency-free worker math matches the independent ZYX rotation',()=>{
  const {Vector3,Quaternion,Euler,MathUtils}=model.pilotMath();
  for(let i=0;i<200;i++){
    const angle={x:Math.sin(i)*3,y:Math.sin(i*2.3)*1.5,z:Math.cos(i*1.7)*3},v=[Math.sin(i*5),Math.cos(i*3),i/50];
    const out=new Vector3(...v).applyQuaternion(new Quaternion().setFromEuler(new Euler().set(angle.x,angle.y,angle.z,'ZYX')));
    rotate(v,angle).forEach((value,k)=>assert.ok(Math.abs(value-[out.x,out.y,out.z][k])<1e-12));
  }
  assert.equal(MathUtils.smoothstep(.5,0,1),.5);assert.equal(MathUtils.clamp(5,0,1),1);
});
test('the solver worker imports nothing, so page policy and file:// cannot block it',()=>{
  const start=html.indexOf('const source = `const THREE'),end=html.indexOf('new Worker(url)',start);
  assert.ok(start>0&&end>start);assert.doesNotMatch(html.slice(start,end),/^\s*import\b|import\(/m);
});
test('a stopped wing is posed at a finite frequency at every rendering call',()=>{
  const pose=new Function(html.match(/const poseFrequency = .*;/)[0]+'return poseFrequency;')();
  assert.equal(pose(0),.5);assert.equal(pose(8),8);
  for(const length of [1,10])for(let phase=0;phase<6.3;phase+=.3){
    const k=model.kinematics(phase,22,0,0,pose(0),length,Infinity);
    assert.ok([k.tipBendY,k.tipSweepZ,k.tipTwistRad,k.pitchRad].every(Number.isFinite));
  }
  const tick=html.slice(html.indexOf('const kinematics = selectWingMotion('),html.indexOf('const wingTipSpeedMps = computeWingTipAirspeed('));
  // Every pose drawn or measured goes through poseAt, which applies the floor.
  assert.doesNotMatch(tick,/computeKinematics\(/);assert.equal(tick.match(/poseAt\(simPhase [-+] dPhase, realFreq\)/g).length,2);
  assert.match(html,/const normalPose = poseAt\(simPhase, realFreq\)/);
  assert.match(html,/const poseAt = [^;]*poseFrequency\(hz\)/);
});
