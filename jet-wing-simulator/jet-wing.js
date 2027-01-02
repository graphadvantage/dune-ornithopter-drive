// Jet-wing flight model. Two turbofans feed tilting body jets, the tip vents of
// all eight wings and a tail-boom nozzle. The engines are assumed to deliver what
// is asked of them. Blown wings carry the craft in cruise and flap slowly.
// Spans are measured from the fold pin, as in the CAD model.
// SI units, except forces marked Kg (kilograms-force). Quasi-static and per wing.
import { bladeStart, bladeEnd, bladeStation, slot, rootArm, rootMount, sectionAt, ventAxisZ, ventLimitDeg, wingProperties } from '../wing-root/structure.js';

// Sizes are design assumptions, not measurements.
export const jetCraft = Object.freeze({
  wings: 8, weightKg: 8500,
  tipJetKg: 275,         // most thrust from one wing's pair of tip vents
  // Steady tail nozzles for pitch and yaw. The craft is 75 ft long; the centre of gravity
  // is taken at the mean wing root in ../meshes, 7.3 m behind the nose.
  lengthMeters: 22.86, tailJetKg: 400, tailArmMeters: 15.5, tailLimitDeg: 30,
  maxForwardMps: 120, maxReverseMps: 20, maxVerticalMps: 10, // flutter is not modelled
  hoverTravelMeters: 7, cruiseTravelMeters: 2.5, cruiseMps: 62, // flapping travel of the tip
  usableLift: 1.4,       // wing lift coefficient with the slot blowing, below stall
  slotLiftGain: 1.4,     // extra section lift where the slot blows
  liftSlope: 5, broadsideDrag: 1.2, wingDrag: 0.012,
  bodyDragM2: 2, verticalDragM2: 12, inducedM2: 2200,
  featherStation: 7.2, maxFeatherRad: 0.3, maxFlapHz: 3
});
const g = 9.80665, air = 1.225, c = jetCraft, count = 150, dx = (bladeEnd - bladeStart) / count;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = t => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const X = Array.from({ length: count }, (_, i) => bladeStart + (i + 0.5) * dx);
const S = X.map(sectionAt), massAt = S.map(s => s.massPerMeter * dx);
// The wing flaps about the ball's centre, which lies inboard of the fold pin.
const reach = rootMount.pinReach, R = X.map(x => x + reach), tipRadius = bladeEnd + reach;
const chordAt = X.map(x => { const s = bladeStation(x); return s.fullTrailing - s.leading; });
const inSlot = X.map(x => x >= slot.start && x < slot.end), slotCount = inSlot.filter(Boolean).length;
const jetShare = inSlot.map(b => b ? 1 / slotCount : 0);
const liftRaw = chordAt.map((w, i) => w * (inSlot[i] ? c.slotLiftGain : 1)), liftSum = liftRaw.reduce((a, b) => a + b);
const liftShare = liftRaw.map(v => v / liftSum);
const armInertia = rootArm.massPerMeter * ((rootArm.to + reach) ** 3 - (rootArm.from + reach) ** 3) / 3;
const wing = wingProperties(), areaM2 = chordAt.reduce((a, w) => a + w * dx, 0) * c.wings;

// Bend a blade held at the arm. Loads are newtons per strip, positive upward.
function bend(loads) {
  const moment = new Array(count), deflection = new Array(count);
  let shear = 0, m = 0, slope = 0, y = 0;
  for (let i = count - 1; i >= 0; i--) { moment[i] = m + shear * dx / 2; m += shear * dx; shear += loads[i]; }
  for (let i = 0; i < count; i++) {
    if (X[i] > rootArm.to) { slope += moment[i] / S[i].flatwiseEI * dx; y += slope * dx; }
    deflection[i] = y;
  }
  return { moment, deflection, tip: y };
}
const ventSin = Math.sin(ventLimitDeg * Math.PI / 180), ventCos = Math.cos(ventLimitDeg * Math.PI / 180);
const flexPerNewton = bend(jetShare).tip; // tip flex from one newton spread along the vent

// Flapping pose. The blade feathers to cancel its own up-and-down speed at
// the feather station, so only the remainder loads it.
function motion(point, phase) {
  const w = 2 * Math.PI * point.frequencyHz, stroke = point.strokeAmpRad * Math.cos(phase);
  const rate = -point.strokeAmpRad * w * Math.sin(phase), accel = -w * w * stroke;
  const speed = Math.abs(point.forwardSpeedMps);
  const feather = clamp(Math.atan(rate * (c.featherStation + reach) / Math.max(speed, 25)), -c.maxFeatherRad, c.maxFeatherRad);
  return { stroke, rate, accel, feather, sweep: 0.15 * point.strokeAmpRad * Math.sin(2 * phase), speed };
}
function flappingLoads(point, m) {
  // Slow flapping approaches the blade's own 5.6 Hz bending rate, which amplifies it.
  const gain = 1 / (1 - Math.min(0.8, point.frequencyHz / wing.firstBendingHz) ** 2);
  return X.map((x, i) => {
    const flow = m.speed * Math.tan(m.feather) - m.rate * R[i];
    return gain * (0.5 * air * chordAt[i] * dx * (c.liftSlope * m.speed * flow + c.broadsideDrag * flow * Math.abs(flow))
      - massAt[i] * R[i] * m.accel);
  });
}
// The vents exist to protect the wing: they push against the flapping load so the
// root and tip torques balance and the blade stays straight.
const wantedBalance = loads => -bend(loads).tip / flexPerNewton;

// Full state at one moment of the flap cycle.
export function sampleJetWing(point, phase) {
  const m = motion(point, phase), flapping = flappingLoads(point, m), most = c.tipJetKg * g;
  const balance = point.balancing ? wantedBalance(flapping) : 0;
  // The vents turn at most 80 degrees from aft, so some thrust always points aft.
  const normal = clamp(balance, -most * ventSin, most * ventSin);
  const aft = Math.max(Math.abs(normal) * ventCos / ventSin, 0.03 * most,
    point.tipAftShare * Math.sqrt(Math.max(0, most * most - normal * normal)));
  const steady = X.map((_, i) => liftShare[i] * point.wingLiftKg * g / c.wings - massAt[i] * g);
  const swing = flapping.map((v, i) => v + jetShare[i] * normal);
  const shape = bend(steady.map((v, i) => v + swing[i]));
  let loadFraction = 0, loadAtMeters = 0;
  for (let i = 0; i < count; i++) if (X[i] > rootArm.to && X[i] < 9.5) {
    const used = Math.abs(shape.moment[i]) / S[i].flatwiseLimit;
    if (used > loadFraction) { loadFraction = used; loadAtMeters = X[i]; }
  }
  // Torque that flapping asks of the root drive, about the ball's centre.
  const rootTorqueKnm = (swing.reduce((sum, v, i) => sum + v * R[i], 0) - armInertia * m.accel) / 1000;
  return { ...m, rootTorqueKnm, normalKg: normal / g, aftKg: aft / g, valve: Math.hypot(normal, aft) / most,
    // Exhaust direction in the blade's frame: 0 aft, +90 degrees down (pushes the wing up).
    ventRad: Math.atan2(normal, aft), swing, swingFlex: bend(swing).tip, tipFlex: shape.tip,
    deflection: shape.deflection, moment: shape.moment, loadFraction, loadAtMeters };
}
// Where the swinging part of the bending passes through zero: the root drives
// the wing inboard of this point and the vent drives it outboard.
function balancePoint(point) {
  const { moment } = bend(sampleJetWing(point, 0).swing);
  for (let i = 1; i < count; i++) if (X[i] > rootArm.to && X[i] < 9.6 && moment[i - 1] * moment[i] < 0)
    return X[i - 1] + dx * moment[i - 1] / (moment[i - 1] - moment[i]);
  return null;
}
export const deflectionAt = (deflection, x) => {
  const at = clamp((x - X[0]) / dx, 0, count - 1), i = Math.min(count - 2, Math.floor(at));
  return deflection[i] + (deflection[i + 1] - deflection[i]) * (at - i);
};

// Where streamlines leave the vents, in the blade's frame.
export const ventStarts = [6.35, 6.75, 7.15, 7.55, 7.95, 8.35, 8.7, 9.05, 9.4, 9.75].map(x => ({ x, z: ventAxisZ(x) }));

const travelAt = speed => c.hoverTravelMeters + (c.cruiseTravelMeters - c.hoverTravelMeters) * smooth(speed / c.cruiseMps);
const strokeAt = speed => Math.asin(travelAt(speed) / 2 / tipRadius);
function peakBalance(point, samples = 24) {
  let peak = 0;
  for (let i = 0; i < samples; i++) peak = Math.max(peak, Math.abs(wantedBalance(flappingLoads(point, motion(point, i / samples * 2 * Math.PI)))));
  return peak / g;
}
// Fastest flapping that the vent can still balance in full.
function balancedFrequency(point, roomKg) {
  let low = 0, high = c.maxFlapHz;
  for (let i = 0; i < 12; i++) {
    const frequencyHz = (low + high) / 2;
    if (peakBalance({ ...point, frequencyHz }) <= roomKg) low = frequencyHz; else high = frequencyHz;
  }
  return low;
}

// Steady force balance for the whole craft at one velocity.
function trim(forward, climb) {
  const speed = Math.hypot(forward, climb), q = 0.5 * air * forward * forward, w = c.weightKg * g;
  const sin = speed ? climb / speed : 0, cos = speed ? Math.abs(forward) / speed : 1;
  // Blown wings only lift with air coming from the front.
  const lift = forward > 0 ? Math.min(w * cos, q * areaM2 * c.usableLift) : 0, total = 0.5 * air * speed * speed;
  const drag = total * (areaM2 * c.wingDrag + c.bodyDragM2 * cos * cos + c.verticalDragM2 * sin * sin)
    + (q > 0 ? lift * lift / (q * c.inducedM2) : 0);
  const up = w + drag * sin - lift * cos, along = Math.sign(forward) * (drag * cos + lift * sin);
  return { lift, drag, up, along };
}
// pitchDeg/yawDeg are exhaust-vector deflections, not aircraft attitude angles.
// Force of the tail nozzle on the craft and its turning moments. Exhaust turned
// up pushes the tail down, so the nose rises; exhaust turned right swings the nose right.
export function tailForces(pitchDeg = 0, yawDeg = 0, limitDeg = c.tailLimitDeg) {
  const limit = clamp(limitDeg, 0, 90);
  const pitch = clamp(pitchDeg, -limit, limit) * Math.PI / 180, yaw = clamp(yawDeg, -limit, limit) * Math.PI / 180;
  const upKg = -c.tailJetKg * Math.sin(pitch), sideKg = -c.tailJetKg * Math.cos(pitch) * Math.sin(yaw);
  return { forwardKg: c.tailJetKg * Math.cos(pitch) * Math.cos(yaw), upKg, sideKg,
    pitchMomentKnm: -upKg * g * c.tailArmMeters / 1000, yawMomentKnm: -sideKg * g * c.tailArmMeters / 1000 };
}

export function solveJetWing(forwardCommand, climbCommand, { frequencyHz = null, tipLimitMps = 340, balancing = true, tailPitchDeg = 0, tailYawDeg = 0, tailLimitDeg = c.tailLimitDeg } = {}) {
  const f = clamp(forwardCommand, -1, 1), v = clamp(climbCommand, -1, 1);
  const wanted = [f * (f < 0 ? c.maxReverseMps : c.maxForwardMps), v * c.maxVerticalMps];
  const scale = Math.min(1, tipLimitMps / (Math.hypot(...wanted) || 1));
  const forward = wanted[0] * scale, climb = wanted[1] * scale, t = trim(forward, climb);
  const point = { forwardSpeedMps: forward, climbSpeedMps: climb, strokeAmpRad: strokeAt(Math.abs(forward)),
    wingLiftKg: t.lift / g, balancing, tipAftShare: 0 };
  let hz = frequencyHz ?? balancedFrequency(point, c.tipJetKg * ventSin * 0.99);
  // Keep flapping plus flight speed under the wingtip limit.
  const spare = Math.sqrt(Math.max(0, tipLimitMps ** 2 - forward ** 2 - climb ** 2));
  hz = clamp(Math.min(hz, spare / (point.strokeAmpRad * tipRadius * 2 * Math.PI)), 0, c.maxFlapHz);
  point.frequencyHz = hz;
  // Open the vents aft only as far as the craft needs forward thrust.
  const cycle = (samples = 48) => Array.from({ length: samples }, (_, i) => sampleJetWing(point, i / samples * 2 * Math.PI));
  const mean = (list, key) => list.reduce((a, s) => a + s[key], 0) / list.length;
  const tail = tailForces(tailPitchDeg, tailYawDeg, tailLimitDeg), alongKg = t.along / g - tail.forwardKg;
  point.tipAftShare = 1;
  const aftRoom = mean(cycle(), 'aftKg') * c.wings;
  point.tipAftShare = aftRoom > 0 ? clamp(alongKg / aftRoom, 0, 1) : 0;
  const sampled = cycle(), tipLift = mean(sampled, 'normalKg') * c.wings, tipThrust = mean(sampled, 'aftKg') * c.wings;
  // The body jets make up the rest. They cannot push down, so the wings give up lift instead.
  let jetUp = t.up / g - tipLift - tail.upKg; const jetAlong = alongKg - tipThrust;
  if (jetUp < 0) { if (forward > 0) point.wingLiftKg = Math.max(0, point.wingLiftKg + jetUp); jetUp = 0; }
  const states = cycle(); // blade loads at the final wing lift
  const unaided = { ...point, balancing: false }, peak = (list, key) => Math.max(...list.map(s => Math.abs(s[key])));
  const bare = Array.from({ length: 48 }, (_, i) => sampleJetWing(unaided, i / 48 * 2 * Math.PI));
  const bodyJetKg = Math.hypot(jetUp, jetAlong);
  return Object.assign(point, { dragKg: t.drag / g, bodyJetKg, bodyLiftKg: jetUp, jetTiltDeg: Math.atan2(jetAlong, jetUp) * 180 / Math.PI,
    tipLiftTotalKg: tipLift, tipThrustTotalKg: tipThrust, tail,
    engineThrustKg: bodyJetKg + c.tailJetKg + c.wings * c.tipJetKg * mean(sampled, 'valve'),
    // Blade pitch that gives the lift, measured from the horizon.
    pitchRad: (t.lift > 0 ? t.lift / (0.5 * air * forward * forward * areaM2 * c.liftSlope) : 0.06)
      + Math.atan2(climb, Math.max(Math.abs(forward), 60)) * (forward < 0 ? -1 : 1),
    peakLoadFraction: peak(states, 'loadFraction'), unaidedLoadFraction: peak(bare, 'loadFraction'),
    rootTorqueKnm: peak(states, 'rootTorqueKnm'), unaidedRootTorqueKnm: peak(bare, 'rootTorqueKnm'), flexSwingMeters: Math.max(...states.map(s => s.swingFlex)) - Math.min(...states.map(s => s.swingFlex)),
    ventMinDeg: Math.min(...states.map(s => s.ventRad)) * 180 / Math.PI, ventMaxDeg: Math.max(...states.map(s => s.ventRad)) * 180 / Math.PI,
    balancePointMeters: hz > 0 ? balancePoint(point) : null });
}
