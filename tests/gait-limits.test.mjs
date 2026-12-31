import assert from 'node:assert/strict';
import test from 'node:test';
import {model} from './kinematics-harness.mjs';
const finish=job=>{let step,count=0;while(!(step=job.next()).done)assert.ok(++count<100000);return step.value;};
const deg=180/Math.PI;
function shape(forward,climb,frequency,length,scale=1,blade=30){
  let stroke=0,sweep=0;
  for(let i=0;i<120;i++){const k=model.kinematics(i/120*2*Math.PI,blade,forward,climb,frequency,length,scale);
    stroke=Math.max(stroke,Math.abs(k.strokeRad)*deg);sweep=Math.max(sweep,Math.abs(k.sweepRad)*deg);}
  return {stroke,sweep,travel:2*(length+.4)*Math.sin(stroke/deg)};
}
test('no giant patterns in fast forward or reverse flight at any wing length',()=>{
  for(const length of [1,3,5,10])for(const [speed,most] of [[40,5.2],[60,4.75]])for(const sign of [-1,1]){
    const s=shape(speed*sign,0,20,length);assert.ok(s.travel<most,JSON.stringify({length,speed,s}));assert.ok(s.sweep<s.stroke*.3);}
});
test('sweep shrinks as flap frequency rises while the wing still carries the vehicle',()=>{
  for(const demand of [0,.5,1]){
    let previous=Infinity;
    for(const frequency of [20,30,40,60]){
      const p=finish(model.pilot(demand,0,frequency,10,340));
      const s=shape(p.forwardSpeedMps,0,frequency,10,p.patternScale);
      assert.equal(p.loadFraction,1);
      // Manual frequency bypasses the limit: above 20 Hz a heavily loaded
      // hovering wing flexes enough to go supersonic, and the app shows it.
      if(demand||frequency<=20)assert.ok(p.peakTipSpeedMps<=345,JSON.stringify(p));
      assert.ok(s.travel<previous*.9,`${frequency} Hz: ${s.travel} vs ${previous}`);previous=s.travel;}
  }
});
test('blade angle is steep in slow flight and climb, shallow in fast flight',()=>{
  const at=(forward,climb)=>finish(model.pilot(forward,climb,null,10,340)).bladeAngleDeg;
  const [hover,slow,cruise,fast,climb]=[at(0,0),at(.2,0),at(.6,0),at(1,0),at(0,1)];
  assert.ok(hover>45&&slow>40&&cruise<35&&fast<25,JSON.stringify({hover,slow,cruise,fast}));assert.ok(climb>fast*1.5);
});
test('the stroke leans forward to hover and stands upright in fast flight, mirrored in reverse',()=>{
  // Slope of the stroke line: fore-aft angle per unit of flap at mid-downstroke.
  const lean=v=>{const h=1e-4,at=p=>model.kinematics(p,30,v,0,8,10,1),a=at(Math.PI-h),b=at(Math.PI+h);
    const twist=at(Math.PI);return (b.sweepRad-a.sweepRad)/(b.strokeRad-a.strokeRad)*Math.sign(v||1)+0*twist.strokeRad;};
  assert.ok(Math.abs(lean(0))>Math.abs(lean(40)));near(lean(20),lean(-20));near(lean(50),lean(-50));
  function near(a,b){assert.ok(Math.abs(a-b)<1e-6,`${a} vs ${b}`);}
});
test('carbon wing mass follows dimensions and inertia costs power that rises with frequency',()=>{
  const short=model.wingMass(1,.4),long=model.wingMass(10,.4);
  assert.ok(long.massKg>30&&long.massKg<40);assert.ok(long.massKg/short.massKg>9&&long.massKg/short.massKg<10);
  assert.ok(long.inertiaKgM2<long.massKg*10.4**2/3*1.05&&long.inertiaKgM2>long.massKg*10.4**2/4);
  const power=f=>model.pilotCycle(40,0,f,10,1,25,128).inertialPowerWatts;
  assert.ok(Math.abs(power(20)/power(10)-8)<.4,'fixed pattern: kinetic energy x rate scales as frequency cubed');
});
