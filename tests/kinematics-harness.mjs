import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Load the real app's model without WebGL, a browser, or CDN dependencies.
// Independent rotation matrices below stand in for Three.js's ZYX Euler API.
export function rotate([x, y, z], { x: pitch, y: sweep, z: stroke }) {
  const ry = y * Math.cos(pitch) - z * Math.sin(pitch);
  const rz = y * Math.sin(pitch) + z * Math.cos(pitch);
  const sx = x * Math.cos(sweep) + rz * Math.sin(sweep);
  const sz = -x * Math.sin(sweep) + rz * Math.cos(sweep);
  return [sx * Math.cos(stroke) - ry * Math.sin(stroke),
    sx * Math.sin(stroke) + ry * Math.cos(stroke), sz];
}
export const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
  lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; }
  length() { return Math.sqrt(this.lengthSq()); }
  normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }
  multiplyScalar(s) { return this.set(this.x * s, this.y * s, this.z * s); }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  applyQuaternion(q) { return this.set(...rotate([this.x, this.y, this.z], q)); }
}
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const MathUtils = {
  clamp, lerp: (a, b, t) => a + (b - a) * t,
  degToRad: degrees => degrees * Math.PI / 180,
  smoothstep: (x, min, max) => { const t = clamp((x - min) / (max - min), 0, 1); return t * t * (3 - 2 * t); }
};
function attribute() {
  return { array: new Float32Array(140 * 3), setXYZ(i, ...xyz) { this.array.set(xyz, i * 3); } };
}
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("    const computeThrustLimitEnvelope =");
const end = html.indexOf("    rebuildFigure8Trace(", start);
const geometryStart = html.indexOf("const wingPlanform =");
const geometryEnd = html.indexOf("function Widget()", geometryStart);
const geometrySource = html.slice(geometryStart, geometryEnd);
assert.ok(start >= 0 && end > start);
const pilotStart = html.indexOf("    // Pilot adapter:");
const pilotEnd = html.indexOf("    // End pilot control adapter.", pilotStart);
const pilotSource = pilotStart >= 0 ? html.slice(pilotStart, pilotEnd) : "";
const position = attribute(), color = attribute();
const context = {
  Math, THREE: { Vector3, MathUtils },
  baseWingLength: 3.25, sceneUnitsPerMeter: 3.25, wingSpanRootX: 1.3,
  tempEuler: { set(x, y, z, order) { assert.equal(order, "ZYX"); Object.assign(this, { x, y, z }); } },
  tempQuat: { setFromEuler(euler) { Object.assign(this, euler); } },
  traceSamples: 140, traceContributions: new Float32Array(140),
  traceGeo: { getAttribute: name => ({ position, color })[name] },
  tracePowerColor: { r: 1, g: 0, b: 0 },
  traceRecoveryColor: { r: 0, g: 1, b: 0 },
  traceBrakingColor: { r: 0, g: 0, b: 1 }
};
vm.createContext(context);
export const model = vm.runInContext(`${geometrySource}\n${html.slice(start, end)}\n${pilotSource}\n({
  kinematics: computeKinematics, sweep: getSweepProfile,
  reaction: evaluateSectionReaction, trace: rebuildFigure8Trace,
  force: computeThrustLimitEnvelope, wingArea: computeWingAreaSquareMeters,
  forceReferenceArea: forceReferenceWingAreaSquareMeters,
  elasticSystem: createAeroelasticSystem, elasticStepper: createAeroelasticStepper,
  elasticCycle: getAeroelasticCycle, sampleElastic: sampleAeroelasticCycle,
  airflow: updateAirflowMesh, tipAirspeed: computeWingTipAirspeed,
  pilot: solvePilotControls, pilotCycle: samplePilotCycle, motionCommand: pilotMotionCommand, baselinePilot: solveFullPatternPilotControls,
  resistance: computePilotResistance, operatingPoint: solvePilotOperatingPoint,
  constrainPattern: constrainPilotPattern, powerReference: getPilotPowerReference, betterPilotPoint: isBetterPilotPoint, curve: getPilotThrustCurve,
  exportCurves: exportPilotCurveCache, restoreCurves: restorePilotCurveCache,
  wingMass: computeWingMassProperties, solutionCount: () => pilotSolutionCache.size, pilotMath: createPilotMath
});`, context);
export const contributions = context.traceContributions;
export const colors = color.array;
export function section(kin, span) {
  const u = 0.72, twist = kin.tipTwistRad * u ** 1.35;
  const slope = (3 * u - 1.5 * u ** 2) / (3.25 * span);
  const raw = [-slope * (kin.tipBendY * Math.cos(twist) + kin.tipSweepZ * Math.sin(twist)), Math.cos(twist), Math.sin(twist)];
  const normal = rotate(raw.map(value => value / Math.hypot(...raw)), kin.quat);
  const chord = rotate([0, -Math.sin(twist), Math.cos(twist)], kin.quat);
  const air = [kin.relativeAirX, kin.relativeAirY, kin.relativeAirZ];
  const normalFlow = dot(air, normal), chordFlow = dot(air, chord);
  const reaction = normal.map(value => -normalFlow * Math.abs(normalFlow) * value);
  return { air, normal, chordFlow, reaction, aoa: Math.atan2(normalFlow, Math.abs(chordFlow)) * 180 / Math.PI };
}

export function pilotRunner(runtime, publish, prewarm = false) {
  const factory = vm.runInNewContext(`${geometrySource}\n${html.slice(start, end)}\n${pilotSource}\ncreatePilotSolverRunner;`, { ...context, ...runtime });
  return factory(publish, prewarm);
}
export const pilotMathRuntime = { ...context.THREE,
  Quaternion: class { setFromEuler(euler) { Object.assign(this, euler); return this; } },
  Euler: class { set(x, y, z, order) { Object.assign(this, { x, y, z, order }); return this; } }
};
