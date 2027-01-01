import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { block, endMark, startMark } from "../wing-root/embed.mjs";
import { jetCraft, sampleJetWing, solveJetWing, tailForces } from "../wing-root/jet-wing.js";
import { ventLimitDeg } from "../wing-root/structure.js";

const cycle = (point, samples = 48) => Array.from({ length: samples }, (_, i) => sampleJetWing(point, i / samples * 2 * Math.PI));
const settings = [[0, 0], [0.2, 0], [0.45, 0], [0.6, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.5, 1], [0.5, -1], [1, 1], [1, -1]];
const near = (a, b, within, message) => assert.ok(Math.abs(a - b) <= within, `${message}: ${a} vs ${b}`);

test("the simulator carries an exact copy of the CAD wing and jet-wing model", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const embedded = html.slice(html.indexOf(startMark), html.indexOf(endMark) + endMark.length);
  assert.ok(embedded === block(), "Run `node wing-root/embed.mjs`");
  const { cadWing, jetWing } = new Function(`${embedded}\nreturn { cadWing, jetWing };`)();
  assert.deepEqual(jetWing.solveJetWing(0.6, 0), solveJetWing(0.6, 0));
  assert.equal(cadWing.ventLimitDeg, ventLimitDeg);
});

test("jets, vents, wings and tail together balance weight and drag", () => {
  for (const [forward, climb] of settings) for (const tailPitchDeg of [0, 20]) {
    const p = solveJetWing(forward, climb, { tailPitchDeg }), speed = Math.hypot(p.forwardSpeedMps, p.climbSpeedMps) || 1;
    const sin = p.climbSpeedMps / speed, cos = Math.abs(p.forwardSpeedMps) / speed || (speed === 1 ? 1 : 0), tilt = p.jetTiltDeg * Math.PI / 180;
    const up = p.bodyJetKg * Math.cos(tilt) + p.tipLiftTotalKg + p.tail.upKg + p.wingLiftKg * cos - p.dragKg * sin;
    near(up, jetCraft.weightKg, 90, `Lift at ${forward}, ${climb}, tail ${tailPitchDeg}`);
    const ahead = p.bodyJetKg * Math.sin(tilt) + p.tipThrustTotalKg + p.tail.forwardKg - Math.sign(forward) * (p.dragKg * cos + solveJetWing(forward, climb).wingLiftKg * sin);
    near(ahead, 0, 40, `Thrust at ${forward}, ${climb}, tail ${tailPitchDeg}`);
  }
});

test("automatic flapping lets the vents cancel the flex it causes", () => {
  for (const [forward, climb] of settings) {
    const p = solveJetWing(forward, climb);
    assert.ok(p.frequencyHz > 0.4 && p.frequencyHz < 2.2);
    assert.ok(p.flexSwingMeters < 0.01, `Flex swing ${p.flexSwingMeters} at ${forward}, ${climb}`);
    near(p.balancePointMeters, 5, 0.2, "Balance point");
    assert.ok(p.peakLoadFraction < 0.5);
  }
  const held = solveJetWing(0.6, 0, { balancing: false }), balanced = solveJetWing(0.6, 0);
  assert.ok(held.flexSwingMeters > 0.4 && held.peakLoadFraction > balanced.peakLoadFraction + 0.05);
  assert.equal(held.balancePointMeters, null);
});

test("the vents reverse through the stroke but never pass their stop", () => {
  for (const [forward, climb] of settings) for (const frequencyHz of [null, 0, 2, 3]) for (const s of cycle(solveJetWing(forward, climb, { frequencyHz }))) {
    assert.ok(Math.abs(s.ventRad) <= ventLimitDeg * Math.PI / 180 + 1e-9 && s.valve <= 1 + 1e-9 && s.aftKg > 0);
  }
  const p = solveJetWing(0.6, 0);
  // Top of the stroke: exhaust up, pushing the tip down. Bottom: the reverse.
  assert.ok(sampleJetWing(p, 0).ventRad < -0.5 && sampleJetWing(p, Math.PI).ventRad > 0.5);
});

test("faster flapping than the vents can balance shows as flex and overload", () => {
  const slow = solveJetWing(0, 0), fast = solveJetWing(0, 0, { frequencyHz: 3 });
  assert.ok(fast.flexSwingMeters > 1 && fast.peakLoadFraction > 1 && slow.peakLoadFraction < 0.2);
  assert.equal(solveJetWing(0, 0, { frequencyHz: 99 }).frequencyHz, jetCraft.maxFlapHz);
});

test("speed follows the sticks, sweep shrinks with speed, and the tip limit holds", () => {
  assert.equal(solveJetWing(1, 0).forwardSpeedMps, jetCraft.maxForwardMps);
  assert.equal(solveJetWing(-1, 0).forwardSpeedMps, -jetCraft.maxReverseMps);
  let last = Infinity;
  for (let forward = 0; forward <= 0.5; forward += 0.1) { const p = solveJetWing(forward, 0); assert.ok(p.strokeAmpRad < last); last = p.strokeAmpRad; }
  for (const tipLimitMps of [0, 15, 50, 340]) { const p = solveJetWing(1, 1, { tipLimitMps });
    assert.ok(Math.hypot(p.forwardSpeedMps, p.climbSpeedMps, p.strokeAmpRad * 10 * 2 * Math.PI * p.frequencyHz) <= tipLimitMps + 1e-6); }
});

test("the tail nozzle turns the nose the way the control says", () => {
  const up = tailForces(30, 0), right = tailForces(0, 30), rest = tailForces();
  assert.ok(up.pitchMomentKnm > 10 && up.upKg < 0 && right.yawMomentKnm > 10 && right.sideKg < 0);
  assert.ok(Math.abs(rest.pitchMomentKnm) + Math.abs(rest.yawMomentKnm) === 0 && rest.forwardKg === jetCraft.tailJetKg);
  for (const t of [up, right]) near(Math.hypot(t.forwardKg, t.upKg, t.sideKg), jetCraft.tailJetKg, 1e-9, "Tail thrust");
});
