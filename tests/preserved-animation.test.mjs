import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const current = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const baseline = execFileSync('git', ['show', '669ac11:index.html'], {encoding: 'utf8'});
function block(source, start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, `Missing protected block: ${start}`);
  return source.slice(a, b);
}
// Approved single-line change: the downstroke now stays powered in descent, so
// the drawn airflow no longer reverses there.
const approved = source => source.replace("* ampScale * (vz < 0 ? -1 : 1);",
  "* ampScale; // The downstroke is powered in descent too.");
// The gait formulas and trace reference changed with approval to carry the
// vehicle's weight. Everything around them must still match 669ac11 exactly.
// A third marker is the block's end in 669ac11 where its neighbor was replaced.
for (const [name, start, end, oldEnd = end] of [
  ['carriage geometry and orientation', '    const drivePods = [];', '    const wingTipLocal ='],
  ['resistance law', '    const computeThrustLimitEnvelope =', '    // One wing\'s share of a vehicle-level force', '    const sweepProfileCache ='],
  ['stroke timing solution', '      let strokePhase = phase;', '      const ampScale =', '      const { ampScale } ='],
  ['wing velocity and airflow', '      const vWingX =', '      const inducedChordInflow ='],
  ['blade section solution', '      // Solve at the same elastic section', '      const required =', '      const referenceY ='],
  ['useful-force weighting and wing pose', '      const referenceAfterStrokeX =', '    const computeWingTipAirspeed ='],
  ['tip speed and structural model', '    const computeWingTipAirspeed =', '    const getAeroelasticCycle ='],
  ['structural loads, cycle sampling and section force', '        const loads = [];', '    const updateAirflowMesh =', '    const getSweepProfile ='],
  ['airflow mesh', '    const updateAirflowMesh =', '    const rebuildFigure8Trace ='],
  ['trace classification threshold and colors', '        traceContributions[i] = contribution;', '    rebuildFigure8Trace('],
  ['carriage actuation, spring animation, housing indicators and wheel spin', '      let activeIndex = 0;\n      let maxDriveTraction = -1;', '      updateFramingBounds();']
]) {
  test(`preserves baseline ${name} byte for byte`, () => {
    assert.equal(block(current, start, end), approved(block(baseline, start, oldEnd)));
  });
}
test('preserves baseline visual frequency and continuous phase increment', () => {
  for (const expression of [
    'const visualHz = jetPoint ? realFreq : 0.45 + (realFreq - 2) / 28 * 1.8;',
    'simPhase = (simPhase + dt * visualHz * Math.PI * 2) % (Math.PI * 2);',
    'ballJointGroup.quaternion.copy(quat);'
  ]) assert.ok(current.includes(expression), expression);
});
