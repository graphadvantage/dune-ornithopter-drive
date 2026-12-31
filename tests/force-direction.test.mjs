import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

// Exercise the actual standalone app function without loading WebGL or its CDN.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("    const computeThrustLimitEnvelope =");
const end = html.indexOf("    const computeKinematics =", start);
assert.ok(start >= 0 && end > start, "App force calculation must be present");
const computeForce = vm.runInNewContext(
  `${html.slice(start, end)}\ncomputeThrustLimitEnvelope;`,
  { THREE: { MathUtils: { clamp: (x, min, max) => Math.max(min, Math.min(max, x)) } } }
);

test("reaction opposes velocity in every flight quadrant, including when limited", () => {
  for (const forward of [-50, -5, -0.3, 0, 0.3, 5, 50]) {
    for (const climb of [-10, -4, -0.3, 0, 0.3, 4, 10]) {
      for (const frequency of [2, 8, 30]) {
        for (const span of [1, 10]) {
          for (const limit of [0, 10, 450, 1600]) {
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

test("direction correction preserves the calibrated force magnitudes", () => {
  for (const sign of [-1, 1]) {
    assert.equal(computeForce(5 * sign, 0, 8, 1, 450).effectiveThrustGrams, 112.5);
    assert.equal(computeForce(0, 4 * sign, 8, 1, 450).effectiveThrustGrams, 117.6);
  }
  const diagonal = computeForce(3, 2, 8, 1, 450);
  assert.ok(Math.abs(diagonal.effectiveThrustGrams - 76.76307706182706) < 1e-9);
});
