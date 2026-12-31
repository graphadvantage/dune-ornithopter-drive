import assert from "node:assert/strict";
import test from "node:test";
import { model, rotate } from "./kinematics-harness.mjs";

const near = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);
const samplePosition = (phase, frequency, length, forward, climb) => {
  const q = model.kinematics(phase, 22, forward, climb, frequency, length, 1e9);
  // Capture scalar angles rather than retaining the model's reused quaternion.
  const [x, y, z] = rotate([1.3 + 3.25 * length, q.tipBendY, q.tipSweepZ],
    { x: q.pitchRad, y: q.sweepRad, z: q.strokeRad });
  return { x, y, z };
};
const speed = (phase, frequency, length, forward, climb) => {
  const h = 0.002;
  return model.tipAirspeed(samplePosition(phase - h, frequency, length, forward, climb),
    samplePosition(phase + h, frequency, length, forward, climb), frequency, h, forward, climb);
};

test("tip speed converts scene units to metres and adds the flight-velocity vector", () => {
  const origin = { x: 0, y: 0, z: 0 };
  near(model.tipAirspeed(origin, { x: 3.25, y: 0, z: 0 }, 1, Math.PI, 0, 0), 1);
  near(model.tipAirspeed(origin, { x: 3.25, y: 0, z: 0 }, 2, Math.PI, 0, 0), 2);
  near(model.tipAirspeed(origin, origin, 8, 0.002, 50, 10), Math.hypot(50, 10));
  near(model.tipAirspeed(origin, { x: 0, y: -6.5, z: 3.25 }, 1, Math.PI, 1, 2), 0);
});

test("physical tip speed stays repeatable while paused and mirrors in reverse flight", () => {
  for (const length of [1, 10]) for (const frequency of [2, 8, 30]) for (const climb of [-10, 0, 10]) {
    const original = speed(0.7, frequency, length, 50, climb);
    speed(3, 8, 1, 0, 0);
    near(speed(0.7, frequency, length, 50, climb), original);
    near(speed(0.7, frequency, length, -50, climb), original);
    assert.ok(Number.isFinite(original) && original >= 0);
  }
});

test("tip-speed telemetry exposes the large-wing overspeed at the physical flap frequency", () => {
  // The tip-travel limit keeps fast flight compact; only frequency overspeeds it.
  let slowPeak = 0, fastPeak = 0;
  for (let i = 0; i < 360; i++) {
    const phase = i * 2 * Math.PI / 360;
    slowPeak = Math.max(slowPeak, speed(phase, 2, 10, 50, 10));
    fastPeak = Math.max(fastPeak, speed(phase, 30, 10, 50, 10));
  }
  assert.ok(slowPeak > 60 && slowPeak < 72);
  assert.ok(fastPeak > 415 && fastPeak < 440);
  assert.ok(slowPeak < 340 && fastPeak > 340);
});
