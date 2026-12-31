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
// Approved gait changes: pattern size, fore-aft sweep and powered AoA. Each is
// swapped back to its 669ac11 text, so any other edit still fails byte for byte.
const approved = [
  ['      const fullStrokeDeg = ', '      const strokeOffsetDeg = ', '      const effectiveAmpScale = '],
  ['        14 ', '        8,\n        24'],
  ['      const hoverAoADeg = ', '      // Recovery is edge-on to local flow.', '      const basePowerAoADeg = ']
];
const restoreApproved = source => !source.includes('const fullStrokeDeg') ? source : approved.reduce((text, [start, end, oldStart = start]) =>
  text.replace(block(text, start, end), () => block(baseline, oldStart, end)), source);
for (const [name, start, end] of [
  ['carriage geometry and orientation', '    const drivePods = [];', '    const wingTipLocal ='],
  ['kinematics, force model, aeroelasticity, airflow and analytic trace', '    const computeThrustLimitEnvelope =', '    rebuildFigure8Trace('],
  ['carriage actuation, spring animation, housing indicators and wheel spin', '      let activeIndex = 0;\n      let maxDriveTraction = -1;', '      updateFramingBounds();']
]) {
  test(`preserves baseline ${name} byte for byte`, () => {
    assert.equal(restoreApproved(block(current, start, end)), block(baseline, start, end));
  });
}
test('preserves baseline visual frequency and continuous phase increment', () => {
  for (const expression of [
    'const visualHz = 0.45 + (realFreq - 2) / 28 * 1.8;',
    'simPhase = (simPhase + dt * visualHz * Math.PI * 2) % (Math.PI * 2);',
    'ballJointGroup.quaternion.copy(quat);'
  ]) assert.ok(current.includes(expression), expression);
});
