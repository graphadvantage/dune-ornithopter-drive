import assert from "node:assert/strict";
import test from "node:test";
import { model, contributions, colors, section, dot } from "./kinematics-harness.mjs";

const near = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);
const phases = Array.from({ length: 140 }, (_, i) => i * 2 * Math.PI / 140);

test("whole-stroke feathering keeps the spar leading and recovery unloaded across flight settings", () => {
  let checked = 0, feathered = 0;
  for (const forward of [-5, -2, 0, 2, 5]) for (const climb of [-4, 0, 4]) {
    for (const span of [1, 3, 6, 7, 10]) for (const frequency of [2, 8, 30]) {
      for (const limit of [0, 450]) {
        let netUseful = 0;
        const reference = forward === 0 && climb === 0 ? [0, -1, 0]
          : [0, -climb, forward].map(value => value / Math.hypot(forward, climb));
        for (const phase of phases) {
          const kin = model.kinematics(phase, 22, forward, climb, frequency, span, limit);
          const flow = section(kin, span);
          assert.ok(Number.isFinite(kin.pitchRad));
          assert.ok(flow.chordFlow >= -1e-8, "The cloth must trail the spar, including in reverse");
          if (kin.powerBlend === 0) {
            near(flow.aoa, 0);
            near(Math.hypot(...flow.reaction), 0);
            feathered++;
          }
          // Pitch loses authority under nearly spanwise flow; elsewhere the
          // commanded AoA must match the actual, fully rotated elastic blade.
          const spanwise = Math.abs(dot(flow.air, [
            Math.cos(kin.strokeRad) * Math.cos(kin.sweepRad),
            Math.sin(kin.strokeRad) * Math.cos(kin.sweepRad), -Math.sin(kin.sweepRad)
          ]));
          const sectionalSpeed = Math.sqrt(Math.max(0, dot(flow.air, flow.air) - spanwise ** 2));
          if (sectionalSpeed > Math.hypot(...flow.air) * 0.05) near(flow.aoa, kin.targetAoADeg);
          netUseful += dot(flow.reaction, reference);
          checked++;
        }
        if (limit > 0) assert.ok(netUseful > 0, "Each complete cycle must produce useful reaction");
      }
    }
  }
  assert.equal(checked, 63000);
  assert.ok(feathered > 10000);
});

test("forward and reverse mirror the entire force trace, including short wings and diagonal flight", () => {
  for (const speed of [0.2, 2, 5]) for (const climb of [-4, 0, 4]) {
    for (const span of [1, 3, 6, 7, 10]) for (const frequency of [2, 8, 30]) {
      model.trace(22, speed, climb, span, frequency, 450);
      const forward = [...contributions], forwardColors = [...colors];
      model.trace(22, -speed, climb, span, frequency, 450);
      contributions.forEach((value, i) => near(value, forward[i], Math.max(1e-6, Math.abs(value) * 1e-6)));
      assert.deepEqual([...colors], forwardColors);
      near(model.sweep(22, speed, climb, frequency, span, 450).amplitude,
        model.sweep(22, -speed, climb, frequency, span, 450).amplitude);
    }
  }
});

test("trace colors follow signed pressure reaction and feathered recovery stays yellow", () => {
  for (const [forward, climb] of [[0, 0], [5, 0], [-5, 0], [0, 4], [0, -4], [-3, 2], [3, -2]]) {
    for (const span of [1, 6, 10]) {
      model.trace(22, forward, climb, span, 8, 450);
      const force = model.force(forward, climb, 8, span, 450);
      const length = Math.hypot(force.thrustYGrams, force.thrustZGrams);
      const reference = length ? [0, force.thrustYGrams / length, force.thrustZGrams / length] : [0, -1, 0];
      const threshold = Math.max(1e-6, Math.max(...contributions.map(Math.abs)) * 0.12);
      const lobePower = [0, 0];
      phases.forEach((phase, i) => {
        const kin = model.kinematics(phase, 22, forward, climb, 8, span, 450);
        const projected = dot(section(kin, span).reaction, reference);
        near(contributions[i], projected, Math.max(1e-6, Math.abs(projected) * 1e-6));
        const expected = projected > threshold ? [1, 0, 0] : projected < -threshold ? [0, 0, 1] : [0, 1, 0];
        assert.deepEqual([...colors.slice(i * 3, i * 3 + 3)], expected);
        if (kin.powerBlend === 0) assert.deepEqual(expected, [0, 1, 0]);
        if (expected[0]) lobePower[i < 70 ? 0 : 1]++;
      });
      assert.ok(lobePower.every(count => count > 0), "Both figure-eight lobes retain a useful power portion");
    }
  }
});

test("zero thrust limit keeps the trace neutral", () => {
  model.trace(22, -5, 4, 6, 30, 0);
  assert.ok(contributions.every(value => value === 0));
  for (let i = 0; i < 140; i++) assert.deepEqual([...colors.slice(i * 3, i * 3 + 3)], [0, 1, 0]);
});

test("adaptive sweep retains useful output and improves modeled force per work over the original sweep", () => {
  function cycle(forward, climb, span, profile) {
    const reference = forward || climb
      ? [0, -climb, forward].map(value => value / Math.hypot(forward, climb)) : [0, -1, 0];
    let useful = 0, work = 0, braking = 0;
    // Denser than the optimizer's quadrature, using independent blade rotation.
    for (let i = 0; i < 360; i++) {
      const kin = model.kinematics(i / 360 * 2 * Math.PI, 22, forward, climb, 8, span, 450, profile);
      const flow = section(kin, span);
      const force = dot(flow.reaction, reference);
      useful += force;
      braking += Math.max(0, -force);
      work += Math.max(0, dot(flow.reaction, [kin.wingVelocityX, kin.wingVelocityY, kin.wingVelocityZ]))
        + 0.015 * Math.hypot(...flow.air) ** 3;
    }
    return { useful, work, braking };
  }
  for (const [forward, climb, span] of [[0, 0, 1], [0, 0, 10], [1, 0, 1], [5, 0, 1], [-5, 0, 6], [-2, 0, 7], [0, 4, 1], [0, -4, 6], [-3, 2, 6], [-3, -2, 6]]) {
    const original = cycle(forward, climb, span, { amplitude: 1 });
    const adaptive = cycle(forward, climb, span);
    assert.ok(adaptive.useful >= original.useful * 0.85, "Do not gain efficiency by unloading the wing");
    assert.ok(adaptive.useful / adaptive.work >= original.useful / original.work * 0.999,
      "The adaptive sweep should improve useful force per estimated work");
    assert.ok(adaptive.braking <= adaptive.useful * 0.12, "Avoid spending the cycle braking");
  }
});


test("expanded velocity envelope stays finite, spar-leading and useful across frequency and span", () => {
  for (const forward of [-50, -25, -5, 0, 5, 25, 50]) for (const climb of [-10, -4, 0, 4, 10]) {
    const reference = forward || climb
      ? [0, -climb, forward].map(value => value / Math.hypot(forward, climb)) : [0, -1, 0];
    for (const frequency of [2, 8, 30]) for (const span of [1, 6, 10]) for (const limit of [0, 450, 1600, 10000, 20000, 50000, 100000]) {
      let netUseful = 0;
      const force = model.force(forward, climb, frequency, span, limit);
      assert.ok(force.effectiveThrustGrams <= limit + 1e-9);
      for (const phase of phases) {
        const kin = model.kinematics(phase, 22, forward, climb, frequency, span, limit);
        const flow = section(kin, span);
        for (const value of [kin.strokeRad, kin.sweepRad, kin.pitchRad, kin.tipBendY, kin.tipSweepZ, kin.tipTwistRad, flow.aoa]) {
          assert.ok(Number.isFinite(value));
        }
        assert.ok(flow.chordFlow >= -1e-7);
        if (kin.powerBlend === 0) near(flow.aoa, 0, 1e-6);
        assert.ok(Math.abs(kin.tipBendY) / (3.25 * span) < 0.03);
        assert.ok(Math.abs(kin.tipTwistRad) < 4 * Math.PI / 180);
        netUseful += dot(flow.reaction, reference);
      }
      if (limit > 0) assert.ok(netUseful > 0, "Expanded flight settings must retain a useful full-cycle reaction");
    }
  }
});
