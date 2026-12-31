import assert from "node:assert/strict";
import test from "node:test";
import { model } from "./kinematics-harness.mjs";

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);
const emptyState = () => ({ q: [0, 0, 0], velocity: [0, 0, 0], acceleration: [0, 0, 0] });
const energy = (system, state) => state.q.reduce((sum, q, i) => sum
  + 0.5 * system.stiffness[i] * q * q + 0.5 * system.mass[i] * state.velocity[i] ** 2, 0)
  + system.coupledStiffness * state.q[0] * state.q[1];

function settle(system, load) {
  const state = emptyState(), advance = model.elasticStepper(system, 1 / 10000);
  for (let i = 0; i < 10000; i++) advance(state, load);
  return state;
}

test("bend/twist coupling reaches the correct static equilibrium and greater stiffness reduces deflection", () => {
  const load = [1200, 0, 50], systems = [model.elasticSystem(3), model.elasticSystem(3, 4)];
  const states = systems.map(system => settle(system, load));
  systems.forEach((system, i) => {
    const [kb, kt, ks] = system.stiffness, cross = system.coupledStiffness;
    const determinant = kb * kt - cross * cross;
    near(states[i].q[0], kt * load[0] / determinant);
    near(states[i].q[1], -cross * load[0] / determinant);
    near(states[i].q[2], load[2] / ks);
    assert.ok(states[i].q[1] < 0, "Bending alone must cause passive washout");
  });
  states[0].q.forEach((value, i) => near(states[1].q[i], value / 4));
  const uncoupled = settle(model.elasticSystem(3, 1, 1, 0), load);
  near(uncoupled.q[1], 0);
});

test("unforced modal motion conserves energy without damping and loses energy with damping", () => {
  for (const damping of [0, 1]) {
    const system = model.elasticSystem(1, 1, damping), state = emptyState();
    state.q = [0.01, -0.02, 0.003];
    state.acceleration = [
      -(system.stiffness[0] * state.q[0] + system.coupledStiffness * state.q[1]) / system.mass[0],
      -(system.stiffness[1] * state.q[1] + system.coupledStiffness * state.q[0]) / system.mass[1],
      -system.stiffness[2] * state.q[2] / system.mass[2]
    ];
    const initial = energy(system, state), advance = model.elasticStepper(system, 1 / 10000);
    let previous = initial;
    for (let i = 0; i < 3000; i++) {
      advance(state, [0, 0, 0]);
      const current = energy(system, state);
      assert.ok(current >= 0);
      if (damping === 0) near(current / initial, 1, 1e-10);
      else assert.ok(current <= previous + initial * 1e-12, "Damping cannot add energy");
      previous = current;
    }
    if (damping > 0) assert.ok(previous < initial * 1e-8);
  }
});

test("load history persists after unloading and damping controls its decay", () => {
  const remainingEnergy = [];
  for (const damping of [0.15, 1]) {
    const system = model.elasticSystem(5, 1, damping), state = emptyState();
    const advance = model.elasticStepper(system, 1 / 10000);
    for (let i = 0; i < 200; i++) advance(state, [1000, 0, 0]);
    const displacement = state.q[0];
    advance(state, [0, 0, 0]);
    assert.ok(Math.abs(state.q[0]) > Math.abs(displacement) * 0.5, "Unloading must not erase structural state");
    const atRelease = energy(system, state);
    for (let i = 0; i < 1000; i++) advance(state, [0, 0, 0]);
    remainingEnergy.push(energy(system, state) / atRelease);
  }
  assert.ok(remainingEnergy[1] < remainingEnergy[0] * 0.001);
});

test("carbon concept stays relatively stiff across frequencies, lengths and flight directions", () => {
  for (const [forward, climb] of [[0, 0], [5, 0], [-5, 0], [0, 4], [0, -4], [3, 2], [-3, -2]]) {
    for (const span of [1, 3, 6, 10]) for (const frequency of [2, 8, 15, 30]) {
      for (const limit of [450, 1600, 10000, 20000, 50000, 100000]) for (let i = 0; i < 128; i++) {
        const kin = model.kinematics(i * 2 * Math.PI / 128, 22, forward, climb, frequency, span, limit);
        const length = 3.25 * span;
        assert.ok(Math.abs(kin.tipBendY) / length < 0.03, "Bending must stay below 3% of span");
        assert.ok(Math.abs(kin.tipSweepZ) / length < 0.01, "In-plane flex must stay below 1% of span");
        assert.ok(Math.abs(kin.tipTwistRad) < 4 * Math.PI / 180, "Elastic twist must stay below four degrees");
      }
    }
  }
});

test("structural cycle is periodic, smooth, independent of query order and retains recovery loading", () => {
  const frequency = 30, span = 6, profile = model.sweep(22, 3, 2, frequency, span, 450);
  const cycle = model.elasticCycle(22, 3, 2, frequency, span, 450, profile);
  const sample = phase => model.sampleElastic(cycle, phase, frequency, span);
  for (const phase of [0, 0.4, 1.5, 4, 6]) {
    const original = sample(phase);
    sample(1); sample(-3); sample(50);
    const repeated = sample(phase), nextCycle = sample(phase + 2 * Math.PI);
    for (const key of ["tipBendY", "tipSweepZ", "tipTwistRad"]) {
      near(original[key], repeated[key]); near(original[key], nextCycle[key]);
    }
  }
  const h = 1e-4, zero = sample(0), before = sample(-h), after = sample(h);
  for (const key of ["tipBendY", "tipSweepZ", "tipTwistRad"]) {
    near((after[key] - zero[key]) / h, (zero[key] - before[key]) / h, 0.005);
  }
  const recovery = model.kinematics(0, 22, 3, 2, frequency, span, 450);
  assert.equal(recovery.powerBlend, 0);
  assert.ok(Math.abs(recovery.tipBendY) + Math.abs(recovery.tipTwistRad) > 1e-5,
    "Feathered recovery still has inertia and a prior loading history");
  const disabled = model.kinematics(1, 22, 3, 2, frequency, span, 0);
  near(disabled.tipBendY, 0); near(disabled.tipTwistRad, 0); near(disabled.tipSweepZ, 0);
});
