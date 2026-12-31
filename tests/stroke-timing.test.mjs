import assert from "node:assert/strict";
import test from "node:test";
import { model } from "./kinematics-harness.mjs";

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);
const clock = (spatialPhase, climb) => spatialPhase - 0.22 * (climb < 0 ? -1 : 1) * Math.sin(spatialPhase);

test("frequency and length preserve the normalized 2:1 Lissajous without swapping lobes", () => {
  for (const [forward, climb] of [[0, 0], [5, 0], [-5, 0], [0, 4], [0, -4], [3, 2], [-3, -2]]) {
    const tilt = Math.max(-0.45, Math.min(0.45, forward * 0.085));
    for (let frequency = 2; frequency <= 30; frequency++) {
      for (let span = 1; span <= 10; span += 0.5) {
        const sample = spatialPhase => model.kinematics(clock(spatialPhase, climb), 22, forward, climb, frequency, span, 450);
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
    const powerMiddle = climb < 0 ? 0 : Math.PI;
    const recoveryMiddle = powerMiddle + Math.PI;
    for (const frequency of [2, 8, 30]) for (const span of [1, 6, 10]) {
      const kin = angle => model.kinematics(clock(angle, climb), 22, -5, climb, frequency, span, 450);
      const power = kin(powerMiddle), recovery = kin(recoveryMiddle);
      assert.ok(power.powerBlend > 0.99);
      assert.equal(recovery.powerBlend, 0);
      near(recovery.targetAoADeg, 0);
      assert.ok(recovery.phaseRate > power.phaseRate * 1.5);
      const cycleStart = kin(0), cycleEnd = kin(2 * Math.PI);
      near(cycleEnd.strokePhase - cycleStart.strokePhase, 2 * Math.PI);
      near(clock(2 * Math.PI, climb) - clock(0, climb), 2 * Math.PI);
      const powerDuration = clock(powerMiddle + Math.PI / 2, climb) - clock(powerMiddle - Math.PI / 2, climb);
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

test("adjacent frequency and length settings blend sweep amplitude instead of switching candidates", () => {
  for (const [forward, climb] of [[0, 0], [5, 0], [3, -2]]) {
    for (const span of [1, 6, 10]) {
      let previous;
      for (let tick = 20; tick <= 300; tick++) {
        const amplitude = model.sweep(22, forward, climb, tick / 10, span, 450).amplitude;
        if (previous !== undefined) {
          const step = Math.abs(amplitude - previous);
          assert.ok(step < 0.04, "A 0.1 Hz change must not switch gaits");
          // Zoom in: a continuous change spreads over fine steps; a switch lands in one.
          if (step > 0.005) {
            let last = previous;
            for (let fine = 1; fine <= 20; fine++) {
              const next = model.sweep(22, forward, climb, tick / 10 - 0.1 + fine * 0.005, span, 450).amplitude;
              assert.ok(Math.abs(next - last) < step * 0.3, "Sweep must change continuously with frequency");
              last = next;
            }
          }
        }
        previous = amplitude;
      }
    }
    for (const frequency of [2, 8, 30]) {
      let previous;
      for (let tick = 10; tick <= 100; tick++) {
        const amplitude = model.sweep(22, forward, climb, frequency, tick / 10, 450).amplitude;
        if (previous !== undefined) assert.ok(Math.abs(amplitude - previous) < 0.06, "A 0.1 m length change must not switch gaits");
        previous = amplitude;
      }
    }
  }
});
