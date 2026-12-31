import assert from "node:assert/strict";
import test from "node:test";
import { model } from "./kinematics-harness.mjs";

const computeForce = model.force;

test("reaction opposes velocity in every flight quadrant, including when limited", () => {
  for (const forward of [-50, -5, -0.3, 0, 0.3, 5, 50]) {
    for (const climb of [-10, -4, -0.3, 0, 0.3, 4, 10]) {
      for (const frequency of [2, 8, 30]) {
        for (const span of [1, 10]) {
          for (const limit of [0, 10, 450, 1600, 10000, 20000, 50000, 100000]) {
            const force = computeForce(forward, climb, frequency, span, limit);
            const magnitude = Math.hypot(force.thrustYGrams, force.thrustZGrams);
            assert.ok(Number.isFinite(magnitude));
            assert.ok(magnitude <= limit + 1e-9);
            assert.ok(Math.abs(magnitude - force.effectiveThrustGrams) < 1e-9);
            const speed = Math.hypot(forward, climb);
            if (speed === 0 || limit === 0) {
              assert.equal(magnitude, 0, "Hover and disabled thrust must be neutral");
            } else {
              // Flight velocity is (0, climb, -forward), including diagonals.
              const alignment = (climb * force.thrustYGrams - forward * force.thrustZGrams)
                / (speed * magnitude);
              assert.ok(Math.abs(alignment + 1) < 1e-12, "Force must be antiparallel to velocity");
            }
          }
        }
      }
    }
  }
});

test("force magnitudes scale with the new blade area while preserving the empirical reference", () => {
  const areaScale = model.wingArea(1) / model.forceReferenceArea;
  for (const sign of [-1, 1]) {
    assert.equal(computeForce(5 * sign, 0, 8, 1, 450).effectiveThrustGrams, 112.5 * areaScale);
    assert.ok(Math.abs(computeForce(0, 4 * sign, 8, 1, 450).effectiveThrustGrams - 117.6 * areaScale) < 1e-9);
  }
  const diagonal = computeForce(3, 2, 8, 1, 450);
  assert.ok(Math.abs(diagonal.effectiveThrustGrams - 76.76307706182706 * areaScale) < 1e-9);
});


test("length scaling follows planform area and the wider high-speed wing still obeys the thrust limit", () => {
  const baseline = computeForce(1, 1, 8, 1, 1000000);
  const long = computeForce(1, 1, 8, 10, 1000000);
  assert.ok(Math.abs(long.effectiveThrustGrams / baseline.effectiveThrustGrams
    - model.wingArea(10) / model.wingArea(1)) < 1e-10);
  const raw = computeForce(50, 10, 30, 10, 1000000);
  const limited = computeForce(50, 10, 30, 10, 100000);
  const originalMagnitude = 93093.73755664569;
  const expected = originalMagnitude * model.wingArea(10) / (model.forceReferenceArea * 10);
  assert.ok(Math.abs(raw.effectiveThrustGrams - expected) < 1e-6);
  assert.ok(raw.effectiveThrustGrams > originalMagnitude * 2);
  assert.equal(limited.effectiveThrustGrams, 100000);
  assert.equal(limited.isLimited, true);
});
