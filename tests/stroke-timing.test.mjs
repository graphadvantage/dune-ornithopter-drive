import assert from "node:assert/strict";
import test from "node:test";
import { model } from "./kinematics-harness.mjs";

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);
// The downstroke carries the vehicle in climb, level flight and descent alike.
const clock = spatialPhase => spatialPhase - 0.22 * Math.sin(spatialPhase);

test("frequency and length preserve the normalized 2:1 Lissajous without swapping lobes", () => {
  for (const [forward, climb] of [[0, 0], [5, 0], [-5, 0], [0, 4], [0, -4], [3, 2], [-3, -2]]) {
    const tilt = (forward < 0 ? -1 : 1) * 0.77 / (1 + (forward / 13) ** 4);
    for (let frequency = 2; frequency <= 30; frequency++) {
      for (let span = 1; span <= 10; span += 0.5) {
        const sample = spatialPhase => model.kinematics(clock(spatialPhase), 22, forward, climb, frequency, span, 450);
        const low = sample(-Math.PI / 2).strokeRad;
        const high = sample(Math.PI / 2).strokeRad;
        const center = (high + low) / 2, amplitude = (high - low) / 2;
        const sweepWithoutTilt = kin => kin.sweepRad + kin.strokeRad * Math.tan(tilt);
        const sweepAmplitude = sweepWithoutTilt(sample(Math.PI / 4));
        assert.ok(amplitude > 0);
        assert.ok(sweepAmplitude * (forward < 0 ? -1 : 1) > 0, "Only a requested direction reversal may mirror the pattern");
        for (let i = 0; i < 16; i++) {
          const angle = i * 2 * Math.PI / 16, kin = sample(angle);
          near((kin.strokeRad - center) / amplitude, Math.sin(angle));
          near(sweepWithoutTilt(kin) / sweepAmplitude, Math.sin(2 * angle));
        }
      }
    }
  }
});

test("power has more dwell than unloaded recovery without changing cycle frequency", () => {
  for (const climb of [-4, 0, 4]) {
    const powerMiddle = Math.PI;
    const recoveryMiddle = powerMiddle + Math.PI;
    for (const frequency of [2, 8, 30]) for (const span of [1, 6, 10]) {
      const kin = angle => model.kinematics(clock(angle), 22, -5, climb, frequency, span, 450);
      const power = kin(powerMiddle), recovery = kin(recoveryMiddle);
      assert.ok(power.powerBlend > 0.99);
      assert.equal(recovery.powerBlend, 0);
      near(recovery.targetAoADeg, 0);
      assert.ok(recovery.phaseRate > power.phaseRate * 1.5);
      const cycleStart = kin(0), cycleEnd = kin(2 * Math.PI);
      near(cycleEnd.strokePhase - cycleStart.strokePhase, 2 * Math.PI);
      near(clock(2 * Math.PI) - clock(0), 2 * Math.PI);
      const powerDuration = clock(powerMiddle + Math.PI / 2) - clock(powerMiddle - Math.PI / 2);
      near(powerDuration / (2 * Math.PI), 0.5 + 0.22 / Math.PI);
      for (let i = 0; i < 20; i++) {
        const phase = i * 2 * Math.PI / 20, step = 1e-5;
        const at = p => model.kinematics(p, 22, -5, climb, frequency, span, 450);
        const position = q => {
          // Convert the illustrated lever arm to metres before differentiating.
          const radius = (1.3 + 0.72 * 3.25 * span) / 3.25;
          return [radius * Math.cos(q.sweepRad) * Math.cos(q.strokeRad),
            radius * Math.cos(q.sweepRad) * Math.sin(q.strokeRad), -radius * Math.sin(q.sweepRad)];
        };
        const current = at(phase), before = position(at(phase - step)), after = position(at(phase + step));
        near((at(phase + step).strokePhase - at(phase - step).strokePhase) / (2 * step), current.phaseRate, 1e-8);
        const expected = after.map((value, axis) => (value - before[axis]) / (2 * step) * 2 * Math.PI * frequency);
        [current.wingVelocityX, current.wingVelocityY, current.wingVelocityZ].forEach((value, axis) =>
          near(value, expected[axis], Math.max(1e-6, Math.abs(value) * 1e-8)));
      }
    }
  }
});
