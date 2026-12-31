import assert from "node:assert/strict";
import test from "node:test";
import { model, rotate } from "./kinematics-harness.mjs";

function station(spanT, segments, row) {
  return { spanT, vertexOffset: row * segments, verticalOffset: 0.35, chordOffset: 0,
    phaseSeed: (spanT - 0.24) / 0.75 * 5.75 };
}
function mesh(stationSpans = Array.from({ length: 24 }, (_, i) => 0.24 + 0.75 * i / 23)) {
  const segments = 40, count = stationSpans.length * segments;
  const positions = { array: new Float32Array(count * 3), setXYZ(i, ...xyz) { this.array.set(xyz, i * 3); } };
  const colors = { array: new Float32Array(count * 4), setXYZW(i, ...rgba) { this.array.set(rgba, i * 4); } };
  return { stations: stationSpans.map((span, i) => station(span, segments, i)), segments, positions, colors, speeds: new Float32Array(count) };
}
function render(forward, climb, frequency, span, limit, phase, scroll, output = mesh()) {
  const kin = model.kinematics(phase, 22, forward, climb, frequency, span, limit);
  const force = model.force(forward, climb, frequency, span, limit);
  const stats = model.airflow(kin, forward, climb, frequency, span, force.ampScale, scroll, output);
  return { kin, stats, output };
}
function anchor(kin, span, item, forward) {
  const u = item.spanT, twist = kin.tipTwistRad * u ** 1.35, bend = 0.5 * u ** 2 * (3 - u);
  return rotate([1.3 + 3.25 * span * u,
    item.verticalOffset * 0.42 * (forward < 0 ? -1 : 1) * Math.cos(twist) + kin.tipBendY * bend,
    item.verticalOffset * 0.42 * (forward < 0 ? -1 : 1) * Math.sin(twist) + kin.tipSweepZ * bend], kin.quat);
}
const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
const point = (output, vertex) => [...output.positions.array.slice(vertex * 3, vertex * 3 + 3)];

test("airflow geometry stays bounded by wing-relative wake length over the full control range", () => {
  for (const [forward, climb] of [[0, 0], [5, 0], [50, 10], [-50, -10], [-50, 10], [0, -10]]) {
    for (const frequency of [2, 8, 30]) for (const span of [1, 6, 10]) for (const limit of [0, 450, 100000]) {
      for (const phase of [0, 0.7, 1.57, 3.14, 4.7]) {
        const { kin, stats, output } = render(forward, climb, frequency, span, limit, phase, 1.2);
        assert.ok(stats.wakeLength <= 0.3 * 3.25 * span + 5.2 + 1e-9);
        assert.ok(stats.upstreamLead <= 0.3 + 1e-9);
        for (const item of output.stations) {
          const origin = anchor(kin, span, item, forward);
          for (let segment = 0; segment < output.segments; segment++) {
            const vertex = item.vertexOffset + segment, position = point(output, vertex);
            assert.ok(position.every(Number.isFinite));
            assert.ok(distance(origin, position) <= stats.wakeLength + 0.11,
              "Velocity must not multiply mesh extent");
            assert.ok(Number.isFinite(output.speeds[vertex]) && output.speeds[vertex] >= 0);
            const alpha = output.colors.array[vertex * 4 + 3];
            assert.ok(alpha >= 0 && alpha <= 1);
          }
          assert.ok(Math.abs(distance(origin, point(output, item.vertexOffset)) - stats.upstreamLead) < 1e-5);
          assert.equal(output.colors.array[item.vertexOffset * 4 + 3], 0);
          assert.equal(output.colors.array[(item.vertexOffset + output.segments - 1) * 4 + 3], 0);
        }
      }
    }
  }
});

test("flow is independent of frame history and pause; physical frequency changes speed without stretching geometry", () => {
  const output = mesh();
  const reference = render(50, 10, 30, 10, 100000, 0.7, 2, output);
  const positions = [...output.positions.array], speeds = [...output.speeds], alpha = [...output.colors.array];
  render(-5, -4, 2, 1, 450, 2, 0, output);
  render(0, 0, 8, 1, 450, 0, 0, output);
  render(50, 10, 30, 10, 100000, 0.7, 2, output);
  assert.deepEqual([...output.positions.array], positions);
  assert.deepEqual([...output.speeds], speeds);
  assert.deepEqual([...output.colors.array], alpha);
  const slow = render(0, 0, 2, 10, 100000, 0.7, 2), fast = render(0, 0, 30, 10, 100000, 0.7, 2);
  assert.ok(fast.stats.maxSpeed > slow.stats.maxSpeed * 10);
  assert.ok(fast.stats.wakeLength / slow.stats.wakeLength < 1.1);
  assert.ok(reference.stats.maxSpeed > reference.stats.minSpeed, "Keep a useful internal velocity range");
});

test("tip-vortex rows are continuous across the old 85-percent boundary", () => {
  const { output } = render(50, 10, 30, 10, 100000, 0.7, 2, mesh([0.85 - 1e-5, 0.85 + 1e-5]));
  for (let i = 0; i < output.segments; i++) {
    assert.ok(distance(point(output, i), point(output, output.segments + i)) < 0.01,
      "Neighboring rows must not jump into separate vortex branches");
  }
});

test("forward/reverse airflow mirrors and a disabled hover field has a uniform zero speed", () => {
  for (const climb of [-10, 0, 10]) {
    const forward = render(50, climb, 30, 10, 100000, 0.7, 2).output;
    const reverse = render(-50, climb, 30, 10, 100000, 0.7, 2).output;
    for (let i = 0; i < forward.speeds.length; i++) {
      const a = point(forward, i), b = point(reverse, i);
      assert.ok(distance([a[0], a[1], -a[2]], b) < 1e-5);
      assert.ok(Math.abs(forward.speeds[i] - reverse.speeds[i]) < 1e-5);
    }
  }
  const { stats, output } = render(0, 0, 8, 10, 0, 0.7, 2);
  assert.equal(stats.minSpeed, 0); assert.equal(stats.maxSpeed, 0);
  assert.ok(output.speeds.every(speed => speed === 0));
});
