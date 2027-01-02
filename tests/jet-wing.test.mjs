import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { jetCraft, sampleJetWing, solveJetWing, tailForces } from "../jet-wing-simulator/jet-wing.js";
import { cowlOuter, rootMount, stowBallDeg, ventLimitDeg } from "../wing-root/structure.js";

const cycle = (point, samples = 48) => Array.from({ length: samples }, (_, i) => sampleJetWing(point, i / samples * 2 * Math.PI));
const settings = [[0, 0], [0.2, 0], [0.45, 0], [0.6, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.5, 1], [0.5, -1], [1, 1], [1, -1]];
const near = (a, b, within, message) => assert.ok(Math.abs(a - b) <= within, `${message}: ${a} vs ${b}`);

test("the jet-wing page and the flapping prototype stay separate", () => {
  const page = readFileSync(new URL("../jet-wing-simulator/index.html", import.meta.url), "utf8");
  const prototype = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(prototype, /jetWing|cadWing|jet-wing/i);
  assert.match(page, /import \* as cadWing from '\.\.\/wing-root\/structure\.js';/);
  assert.match(page, /import \* as jetWing from '\.\/jet-wing\.js';/);
  assert.match(page, /script-src 'self'/);
  assert.doesNotMatch(page, /computeKinematics|createPilotSolverRunner|vehicleModel|Flight mode/);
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
    assert.ok(p.frequencyHz > 0.9 && p.frequencyHz < 2.2);
    assert.ok(p.flexSwingMeters < 0.01, `Flex swing ${p.flexSwingMeters} at ${forward}, ${climb}`);
    near(p.balancePointMeters, 5, 0.2, "Balance point");
    assert.ok(p.peakLoadFraction < 0.5);
  }
  // The vents' purpose: less bending and less root torque at the same flap rate.
  for (const [forward, climb] of settings) { const p = solveJetWing(forward, climb);
    assert.ok(p.peakLoadFraction < p.unaidedLoadFraction - 0.05, `Load at ${forward}, ${climb}`);
    assert.ok(p.rootTorqueKnm < p.unaidedRootTorqueKnm * 0.65, `Root torque at ${forward}, ${climb}`); }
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
    assert.ok(Math.hypot(p.forwardSpeedMps, p.climbSpeedMps, p.strokeAmpRad * (10 + rootMount.pinReach) * 2 * Math.PI * p.frequencyHz) <= tipLimitMps + 1e-6); }
});

test("the root cowl clears the drive rollers at full stroke", () => {
  // Rollers on the page: radius 0.26 and centre 0.26 outside the ball, in scene units of 1/3.25 m.
  const roller = 0.26 / 3.25, centre = rootMount.ballRadius + roller;
  const tilt = Math.max(...settings.flatMap(([f, c]) => cycle(solveJetWing(f, c)).map(s => Math.hypot(s.stroke, s.sweep))));
  for (let x = rootMount.splitAt; x < rootMount.mouthAt; x += 0.005) {
    const r = cowlOuter(x), ahead = x * Math.cos(tilt) - r * Math.sin(tilt), out = x * Math.sin(tilt) + r * Math.cos(tilt);
    assert.ok(Math.hypot(ahead, out - centre) > roller + 0.02, `Cowl meets a roller at ${x.toFixed(3)} m`);
  }
});

test("the stowed cowl stays clear of the drive rollers", () => {
  const turn = stowBallDeg * Math.PI / 180, radius = 0.26 / 3.25, half = 0.07 / 3.25, out = rootMount.ballRadius + radius;
  for (const tilt of [Math.PI / 4, -Math.PI / 4, 0]) for (let x = rootMount.splitAt; x <= rootMount.mouthAt; x += 0.005) for (let a = 0; a < 2 * Math.PI; a += 0.02) {
    const up = cowlOuter(x) * Math.cos(a), aft = cowlOuter(x) * Math.sin(a);
    const px = x * Math.cos(turn) + up * Math.sin(turn), py = -x * Math.sin(turn) + up * Math.cos(turn);
    // Into the frame of a lower roller, 60 degrees aft of straight down.
    const radial = -py / 2 + aft * Math.sqrt(3) / 2 - out, along = py * Math.sqrt(3) / 2 + aft / 2;
    const axle = along * Math.cos(tilt) + px * Math.sin(tilt), side = -along * Math.sin(tilt) + px * Math.cos(tilt);
    assert.ok(Math.hypot(Math.max(0, Math.hypot(radial, side) - radius), Math.max(0, Math.abs(axle) - half)) > 0.01, `Cowl meets a roller at ${x.toFixed(2)} m`);
  }
});

test("the tail nozzle turns the nose the way the control says", () => {
  const up = tailForces(30, 0), right = tailForces(0, 30), rest = tailForces();
  assert.ok(up.pitchMomentKnm > 10 && up.upKg < 0 && right.yawMomentKnm > 10 && right.sideKg < 0);
  assert.ok(Math.abs(rest.pitchMomentKnm) + Math.abs(rest.yawMomentKnm) === 0 && rest.forwardKg === jetCraft.tailJetKg);
  for (const t of [up, right]) near(Math.hypot(t.forwardKg, t.upKg, t.sideKg), jetCraft.tailJetKg, 1e-9, "Tail thrust");
});

test("full simulation can vector the tail to 20 degrees without changing the reference page's default stop", () => {
  assert.equal(jetCraft.tailLimitDeg, 30);
  const tail = tailForces(20, -20, 20), r = 20 * Math.PI / 180;
  near(tail.upKg, -jetCraft.tailJetKg * Math.sin(r), 1e-9, "20 degree pitch");
  near(tail.sideKg, jetCraft.tailJetKg * Math.cos(r) * Math.sin(r), 1e-9, "20 degree yaw");
  near(Math.hypot(tail.forwardKg, tail.upKg, tail.sideKg), jetCraft.tailJetKg, 1e-9, "Tail thrust magnitude");
  assert.deepEqual(tailForces(90, -90, 20), tail, "New angular stop clamps at 20 degrees");
  assert.deepEqual(tailForces(70, -70), tailForces(30, -30), "Original 30 degree default retained");
  const point = solveJetWing(0.6, 0.2, { tailPitchDeg: 20, tailYawDeg: -20, tailLimitDeg: 20 });
  assert.deepEqual(point.tail, tail, "Solver actually applies the full requested angles");
  assert.ok([point.bodyJetKg, point.engineThrustKg, point.jetTiltDeg, point.frequencyHz].every(Number.isFinite));
});
