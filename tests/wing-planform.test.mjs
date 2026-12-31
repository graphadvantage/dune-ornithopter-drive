import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const wingPlanform ="), end = html.indexOf("function Widget()", start);
assert.ok(start >= 0 && end > start);
const { profile, sections } = vm.runInNewContext(`${html.slice(start, end)}\n({profile: wingPlanform, sections: buildWingSections});`);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);
const area = (rows, length) => rows.slice(1).reduce((sum, row, i) =>
  sum + (row.fraction - rows[i].fraction) * length * (row.chordMeters + rows[i].chordMeters) / 2, 0);

test("the blade keeps a 0.40 m body and a 0.20 m tip across all selectable lengths", () => {
  for (const length of [1, 2.5, 5, 10]) {
    const rows = sections(length, 32);
    near(rows[0].fraction, 0); near(rows.at(-1).fraction, 1);
    near(rows[0].chordMeters, 0.08); near(rows.at(-1).chordMeters, 0.20);
    near(rows[1].fraction * length, 0.12);
    let tipRows = 0;
    rows.forEach((row, i) => {
      if (i) assert.ok(row.fraction > rows[i - 1].fraction);
      assert.ok(row.chordMeters > 0 && row.chordMeters <= 0.4);
      if (i === 0) return;
      if (row.fraction <= 0.85 + 1e-12) near(row.chordMeters, 0.4);
      else {
        near(row.chordMeters, 0.4 - 0.2 * (row.fraction - 0.85) / 0.15);
        tipRows++;
      }
    });
    assert.ok(tipRows >= 4, "Retain enough outer-span stations for elastic bending");
    assert.ok(rows.some(row => Math.abs(row.fraction - 0.85) < 1e-12), "Taper must start at exactly 85% span");
  }
});

test("projected area follows the rectangular body, root transition and outer-span taper", () => {
  for (const length of [1, 2.5, 5, 10]) {
    const expected = 0.4 * length - 0.5 * (0.4 - 0.08) * 0.12 - 0.5 * (0.4 - 0.2) * 0.15 * length;
    near(area(sections(length, 32), length), expected);
  }
  near(area(sections(10, 32), 10), 3.8308);
  near(profile.tipTransitionFraction, 0.15);
});
