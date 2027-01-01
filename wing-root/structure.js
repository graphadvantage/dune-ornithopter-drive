// Structure of the carbon blade, in SI units. No dependencies, so both the CAD
// model and the simulator can import it. x is metres outboard of the fold pin.
const table = rows => x => {
  if (x <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) if (x <= rows[i][0]) {
    const [x0, y0] = rows[i - 1], [x1, y1] = rows[i];
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return rows.at(-1)[1];
};
// The same table with matched slopes, for surfaces that must look fair.
const fair = rows => {
  const slope = i => { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  return x => {
    if (x <= rows[0][0]) return rows[0][1];
    const i = rows.findIndex(row => x <= row[0]);
    if (i < 0) return rows.at(-1)[1];
    const [x0, y0] = rows[i - 1], [x1, y1] = rows[i], h = x1 - x0, t = (x - x0) / h;
    return y0 * (1 + 2 * t) * (1 - t) ** 2 + h * slope(i - 1) * t * (1 - t) ** 2 + y1 * t * t * (3 - 2 * t) + h * slope(i) * t * t * (t - 1);
  };
};

// Root mount. The drive turns the ball; the cowl, clevis and wing ride on it. The
// cowl's shape is measured from the rotor in ../meshes: a dome of radius R around
// the ball's centre that runs into a straight cone at 0.35 R, with the mouth at
// 1.10 R and the fold pin at 1.84 R. Its cover lifts off at splitAt: forward of
// that, the cowl clears the drive rollers at full stroke.
export const rootMount = Object.freeze({ ballRadius: 0.323, cowlRadius: 0.4, coneFrom: 0.14,
  splitAt: 0.24, mouthAt: 0.44, mouthRadius: 0.196, pinReach: 0.74 });
// Stowing uses only the two real joints. The fold pin swings the wing aft; then the
// ball rolls about the fore-aft axis, tipping the joint down and the folded wing's
// trailing edge up. Past about 55 degrees the cowl would meet the drive rollers.
export const stowBallDeg = 50;
export const stowPose = progress => {
  const t = Math.max(0, Math.min(1, progress));
  return { foldDeg: 90 * Math.min(1, t / 0.6), ballDeg: stowBallDeg * Math.max(0, (t - 0.6) / 0.4) };
};
// Outer radius of the cowl, x metres outboard of the ball's centre.
export const cowlOuter = x => {
  const { cowlRadius: r, coneFrom: from, mouthAt, mouthRadius } = rootMount, start = Math.sqrt(r * r - from * from);
  return x <= from ? Math.sqrt(Math.max(0, r * r - x * x)) : start + (mouthRadius - start) * (x - from) / (mouthAt - from);
};

// Outer planform, unchanged from the reference geometry.
export const slot = Object.freeze({ start: 6.14, end: 9.965, setback: 0.052, railChord: 0.012, railDepth: 0.006 });
export const bladeStart = 1.06, bladeEnd = 10;
export function bladeStation(x) {
  const taper = Math.max(0, Math.min(1, (x - 8.5) / 1.5));
  const leading = -0.105 + taper * 0.045;
  const fullTrailing = x < 1.1 ? 0.07 : x < 2.0 ? 0.07 + (x - 1.1) / 0.9 * 0.225 : 0.295 - taper * 0.155;
  const slotted = x >= slot.start && x < slot.end;
  return { leading, trailing: fullTrailing - (slotted ? slot.setback : 0), fullTrailing };
}

// Deep where bending peaks, thinning toward the tip. The root end is limited
// by the 117 mm arm that it slides into.
export const bladeThickness = fair([[1.06, 0.092], [1.4, 0.103], [1.7, 0.112], [2.05, 0.121], [2.6, 0.122], [3.2, 0.118], [4, 0.107], [5, 0.092],
  [6.2, 0.074], [7, 0.062], [8, 0.048], [9, 0.035], [10, 0.018]]);
// Centres the root on the arm, which sits slightly below the fold axis.
export const bladeOffset = fair([[1.06, -0.0085], [1.8, -0.0085], [3.2, 0], [4, 0], [10, 0]]);
// Half-depth of the symmetric section, as a share of its thickness: an elliptic
// nose, a flat top that keeps the spar caps at full depth, and a thin tail.
export const airfoil = u => u < 0.2 ? 0.5 * Math.sqrt(1 - (1 - u / 0.2) ** 2)
  : u <= 0.52 ? 0.5 : 0.5 * (1 - ((u - 0.52) / 0.48) ** 1.6);

// Two vents, one along each straight run of the cutout, recessed into the blade
// edge. Each is a tube that turns about its own axis inside a cove.
export const vents = Object.freeze([Object.freeze({ from: 6.165, to: 8.48 }), Object.freeze({ from: 8.52, to: 9.94 })]);
export const ventLimitDeg = 80, ventThroat = 0.00075; // nozzle throat height, m
export const ventRadius = table([[8.5, 0.012], [9.94, 0.0058]]);
export const coveRadius = x => ventRadius(x) + 0.0012;
const cutEdge = x => bladeStation(x).fullTrailing - slot.setback;
export const ventAxisZ = x => cutEdge(x) + 0.3 * ventRadius(x);
// Half-depth of the blade where the cove needs a blunt edge instead of a sharp one.
export const ventLip = x => coveRadius(x) * 0.96 + 0.0012;
const ease = t => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
// Half-depth of the blade at chord fraction u, including the vent housing.
export function bladeHalf(x, u) {
  const depth = bladeThickness(x), plain = depth * airfoil(u);
  const share = x >= slot.end ? 1 - ease((x - slot.end) / 0.03) : ease((x - slot.start + 0.2) / 0.2);
  if (!share) return plain;
  const s = bladeStation(x), z = u * (s.trailing - s.leading), cut = cutEdge(x) - s.leading, v = z / cut, lip = ventLip(x);
  const housed = v <= 0.52 ? depth * airfoil(v) : v <= 1 ? lip + (depth / 2 - lip) * (1 - ((v - 0.52) / 0.48) ** 1.6)
    : lip * Math.max(0, 1 - (z - cut) / slot.setback);
  return plain + (housed - plain) * share;
}

export const layup = Object.freeze({
  capFrom: 0.09, capTo: 0.62, webThickness: 0.002, // spar box, as chord fractions
  cap: table([[1.06, 0.015], [1.3, 0.0265], [1.5, 0.034], [1.68, 0.040], [1.75, 0.040], [2.1, 0.0205], [2.6, 0.0160], [3.2, 0.0128], [4, 0.0112], [5, 0.0094], [6.2, 0.0081], [7, 0.0061], [8, 0.0031], [9, 0.0011], [9.6, 0.0005], [9.9, 0]]),
  skin: table([[1.06, 0.002], [4, 0.0014], [7, 0.0009], [10, 0.0007]])
});
// Design values, not test data. Fatigue stress is the repeated-bending limit.
export const materials = Object.freeze({
  cap: { density: 1600, modulus: 130e9, fatigueStress: 450e6 }, // lengthwise carbon
  skin: { density: 1600, modulus: 18e9 },                       // +/-45 degree carbon
  core: { density: 48 }, joints: 1.05                           // honeycomb; adhesive and fittings
});

// Bleed air. A ported barrel on the fold pin is the shut-off valve: its window
// lines up with the moving eye only while the wing is deployed.
export const bleedValve = Object.freeze({ barrelRadius: 0.058, eyeRadius: 0.095, halfWidth: 0.030, halfHeight: 0.028 });
export const valveClosedDeg = 2 * Math.asin(bleedValve.halfWidth / bleedValve.barrelRadius) * 180 / Math.PI;
export const bleedOpening = foldDeg => Math.max(0, 1 - Math.abs(foldDeg) / valveClosedDeg);
// Titanium duct through the arm and between the spar caps. Its outline is a
// rounded box; power 2 is an ellipse, higher powers are squarer.
export const bleedDuct = Object.freeze({ from: 0.235, to: 9.6, wall: 0.0007, density: 4430 });
const inner = [[0.235, 0.032, 0.032, 0, 2], [0.42, 0.046, 0.026, -0.006, 4], [0.95, 0.046, 0.026, -0.0085, 4]];
const innerAt = [1, 2, 3, 4].map(k => table(inner.map(row => [row[0], row[k]])));
function bladeDuct(x) {
  const s = bladeStation(x), chord = s.trailing - s.leading, gap = 0.004;
  const low = Math.max(s.leading + layup.capFrom * chord + gap, x < 1.75 ? -0.064 : -1), high = s.leading + layup.capTo * chord - gap;
  const centreZ = (low + high) / 2, depth = bladeHalf(x, (centreZ - s.leading) / chord) - layup.skin(x) - layup.cap(x);
  // Full spar width only where the caps leave little depth; narrower is lighter.
  const halfWidth = Math.min((high - low) / 2, table([[1.75, 0.085], [2.1, 0.045]])(x));
  return { halfWidth, halfHeight: Math.max(0.001, 0.94 * depth - 0.0005), centreZ, centreY: bladeOffset(x), power: 4 };
}
export function bleedSection(x) {
  const root = { halfWidth: innerAt[0](x), halfHeight: innerAt[1](x), centreZ: 0, centreY: innerAt[2](x), power: innerAt[3](x) };
  const mix = Math.max(0, Math.min(1, (x - 0.95) / 0.13)), blade = mix ? bladeDuct(Math.max(bladeStart, x)) : root, out = {};
  for (const key in root) out[key] = root[key] + (blade[key] - root[key]) * mix;
  // Area of a superellipse, from its exact gamma-function value at powers 2 and 4.
  const fill = Math.PI + (3.7081 - Math.PI) * (out.power - 2) / 2;
  out.areaM2 = fill * out.halfWidth * out.halfHeight;
  out.massPerMeter = 2 * Math.PI * Math.hypot(out.halfWidth, out.halfHeight) / Math.SQRT2 * 1.1 * bleedDuct.wall * bleedDuct.density;
  return out;
}
export const ventThroatM2 = vents.reduce((sum, v) => sum + (v.to - v.from) * ventThroat, 0);

export function sectionAt(x) {
  const s = bladeStation(x), chord = s.trailing - s.leading, thickness = bladeThickness(x), n = 200, dz = chord / n;
  const { cap, skin, core } = materials, capThickness = layup.cap(x), skinThickness = layup.skin(x);
  let mass = 0, flat = 0, edge = 0, edgeMoment = 0, axial = 0, depth = 0;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, z = u * chord, half = bladeHalf(x, u), outer = Math.min(half, skinThickness);
    const inCap = u >= layup.capFrom && u <= layup.capTo, ply = inCap ? Math.min(half - outer, capThickness) : 0;
    const a = half - outer, b = a - ply;
    const flatStrip = 2 / 3 * dz * (skin.modulus * (half ** 3 - a ** 3) + cap.modulus * (a ** 3 - b ** 3));
    const stiff = 2 * dz * (skin.modulus * outer + cap.modulus * ply);
    flat += flatStrip; axial += stiff; edge += stiff * z * z; edgeMoment += stiff * z;
    mass += dz * 2 * (skin.density * outer + cap.density * ply + core.density * b);
    if (inCap) depth = Math.max(depth, a);
  }
  for (const u of [layup.capFrom, layup.capTo]) mass += skin.density * layup.webThickness * 2 * bladeHalf(x, u);
  if (x >= slot.start && x < slot.end) mass += skin.density * 0.68 * slot.railChord * slot.railDepth;
  mass *= materials.joints;
  if (x < bleedDuct.to) mass += bleedSection(x).massPerMeter;
  if (vents.some(v => x >= v.from && x <= v.to)) mass += bleedDuct.density * 2 * Math.PI * ventRadius(x) * 0.0025;
  const centre = edgeMoment / axial, edgewise = edge - axial * centre * centre;
  const reach = Math.max(centre - layup.capFrom * chord, layup.capTo * chord - centre);
  return { chord, thickness, massPerMeter: mass, flatwiseEI: flat, edgewiseEI: edgewise,
    // Bending moment at which the carbon caps reach their fatigue stress.
    flatwiseLimit: capThickness > 0 ? cap.fatigueStress * flat / (cap.modulus * depth) : 0,
    edgewiseLimit: capThickness > 0 ? cap.fatigueStress * edgewise / (cap.modulus * reach) : 0 };
}

// Titanium root arm, sized as a hollow box with 25 mm walls inside the CAD arm.
export const rootArm = Object.freeze({ from: 0.35, to: 1.7, massPerMeter: 4430 * (0.17 * 0.113 - 0.12 * 0.063) });

// Peak air load per wing seen in the simulator (10 m wing, full climb). It is
// spread along the blade as chord times distance squared.
export const peakAirLoadNewtons = 2420 * 9.80665;
const strips = 447, step = (bladeEnd - bladeStart) / strips;
const stripAt = Array.from({ length: strips }, (_, i) => bladeStart + (i + 0.5) * step);
const loadShare = stripAt.map(x => { const s = bladeStation(x); return (s.fullTrailing - s.leading) * x * x; });
const loadTotal = loadShare.reduce((a, b) => a + b);
export const airLoadMoment = x => stripAt.reduce((sum, at, i) =>
  at > x ? sum + peakAirLoadNewtons * loadShare[i] / loadTotal * (at - x) : sum, 0);

// Everything the simulator needs beside the mesh. Inertia is about the fold pin.
export function wingProperties() {
  const sections = stripAt.map(sectionAt), mass = sections.map(s => s.massPerMeter * step);
  const bladeMassKg = mass.reduce((a, b) => a + b), moment = mass.reduce((a, m, i) => a + m * stripAt[i], 0);
  const bladeInertiaKgM2 = mass.reduce((a, m, i) => a + m * stripAt[i] ** 2, 0);
  const armMassKg = rootArm.massPerMeter * (rootArm.to - rootArm.from);
  const armInertiaKgM2 = rootArm.massPerMeter * (rootArm.to ** 3 - rootArm.from ** 3) / 3;
  // First flatwise bending mode of the blade held at the arm (Rayleigh iteration).
  let shape = stripAt.map(x => Math.max(0, x - rootArm.to) ** 2), omega = 0;
  for (let pass = 0; pass < 12; pass++) {
    const bend = new Array(strips).fill(0); let shear = 0, moment = 0;
    for (let i = strips - 1; i >= 0; i--) { bend[i] = moment + shear * step / 2; moment += shear * step; shear += mass[i] * shape[i]; }
    let slope = 0, y = 0;
    const deflection = stripAt.map((x, i) => { if (x > rootArm.to) { slope += bend[i] / sections[i].flatwiseEI * step; y += slope * step; } return y; });
    omega = Math.sqrt(shape.at(-1) / y); shape = deflection.map(v => v / y);
  }
  return { bladeMassKg, armMassKg, massKg: bladeMassKg + armMassKg, bladeCentreOfMassMeters: moment / bladeMassKg,
    bladeInertiaKgM2, inertiaKgM2: bladeInertiaKgM2 + armInertiaKgM2, firstBendingHz: omega / (2 * Math.PI) };
}
