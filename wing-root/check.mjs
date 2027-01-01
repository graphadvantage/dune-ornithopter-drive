import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';

// Canvas is only used to create the procedural material; geometry is real Three.js.
globalThis.document = { createElement: () => ({ width: 128, height: 128,
  getContext: () => ({ fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }) }) };
const { createWingAssembly, bladeStation } = await import('./model.js');
const { airLoadMoment, bladeHalf, bladeThickness, bleedOpening, bleedSection, coveRadius, layup, rootMount, sectionAt, slot, stowBallDeg, stowPose, valveClosedDeg,
  ventAxisZ, ventLimitDeg, ventLip, ventRadius, vents, ventThroat, ventThroatM2, wingProperties } = await import('./structure.js');
const model = createWingAssembly();
let meshes = 0, vertices = 0;
model.group.traverse(object => {
  if (!object.isMesh) return;
  meshes++;
  const positions = object.geometry.getAttribute('position');
  assert.ok(positions.array.every(Number.isFinite), `${object.name} must have finite vertices`);
  vertices += positions.count;
});
assert.ok(Math.abs(bladeStation(10).fullTrailing - bladeStation(10).leading - .2) < 1e-10);
assert.ok(Math.abs(bladeStation(5).fullTrailing - bladeStation(5).leading - .4) < 1e-10);
const blade = model.parts.find(part => part.name.startsWith('Carbon blade'));
assert.equal(blade.geometry.boundingBox.max.x, 10);
assert.ok(Math.abs(blade.geometry.boundingBox.max.x-blade.geometry.boundingBox.min.x-8.94)<1e-6);
// Independent planform calculation: root flare + rectangular body + tip taper,
// then subtract the actual 40mm opening between the blade and its 12mm rail.
const expectedOuter=.175*.04+(.175+.4)/2*.9+.4*6.5+(.4+.2)/2*1.5;
const expectedSlot=(9.965-6.14)*(.052-.012);
assert.ok(Math.abs(model.area.outerPlanformM2-expectedOuter)<1e-9);
assert.ok(Math.abs(model.area.slotM2-expectedSlot)<1e-6);
assert.ok(Math.abs(model.area.planformM2-(expectedOuter-expectedSlot))<1e-6);

// The spar must stay inside the shell, and the blade root inside the arm depth.
const arm = new THREE.Box3().setFromObject(model.group.getObjectByName('Ribbed tapered root arm'));
const shell = blade.geometry.getAttribute('position');
for (let i = 0; i < shell.count; i++) if (shell.getX(i) < 1.7)
  assert.ok(shell.getY(i) > arm.min.y && shell.getY(i) < arm.max.y, 'Blade root must fit inside the arm');
const caps = ['Upper', 'Lower'].map(name => new THREE.Box3().setFromObject(model.group.getObjectByName(`${name} spar cap`)));
assert.ok(caps[0].max.y < blade.geometry.boundingBox.max.y && caps[1].min.y > blade.geometry.boundingBox.min.y);
// Outside the arm the caps carry the peak air load below their fatigue limit.
for (let x = 1.71; x < 9.5; x += .1) {
  const use = airLoadMoment(x) / sectionAt(x).flatwiseLimit;
  assert.ok(use < 1, `Blade overloaded by air load at ${x.toFixed(2)}m: ${use.toFixed(2)}`);
}
const properties = wingProperties();
assert.ok(Object.values(properties).every(value => Number.isFinite(value) && value > 0));
assert.ok(bladeThickness(2.5) < .125);

model.group.updateMatrixWorld(true);
// The rounded fairings conceal the pin from above and below, while the middle
// of the clevis stays open. These are separate covers, not thicker cheek plates.
for (const [side,direction] of [[1,'Upper'],[-1,'Lower']]) {
  const hit=new THREE.Raycaster(new THREE.Vector3(0,side*.6,0),new THREE.Vector3(0,-side,0))
    .intersectObject(model.group,true).find(hit=>hit.object.isMesh);
  assert.equal(hit.object.name,`${direction} clevis shroud cover`);
}
const sideOpening=new THREE.Raycaster(new THREE.Vector3(-.16,0,.4),new THREE.Vector3(0,0,-1))
  .intersectObject(model.group,true).filter(hit=>hit.object.isMesh&&!hit.object.name.startsWith('Bleed duct'));
assert.equal(sideOpening.length,0,'Only the bleed duct may cross the central clevis side gap');

// Bleed path. Deployed, a straight line runs through the valve; folded past the
// closing angle, solid metal of the moving eye blocks it.
const throughJoint = z => new THREE.Raycaster(new THREE.Vector3(-.2, 0, z), new THREE.Vector3(1, 0, 0), 0, .4)
  .intersectObject(model.group, true).filter(hit => hit.object.isMesh);
for (const z of [-.028, 0, .028]) assert.equal(throughJoint(z).length, 0, `Open valve must be clear at z ${z}`);
assert.equal(bleedOpening(0), 1); assert.equal(bleedOpening(90), 0); assert.ok(valveClosedDeg < 70);
for (const degrees of [Math.ceil(valveClosedDeg), 75, 90]) {
  model.setPose(degrees);
  for (const z of [-.028, 0, .028]) assert.ok(/eye wall/.test(throughJoint(z)[0]?.object.name), `Eye must close the valve at ${degrees}°`);
  assert.equal(model.exhaust.visible, false, 'No exhaust with the joint shut');
}
model.setPose(0);
assert.equal(model.exhaust.visible, true);
// The duct fits between the spar caps and never chokes the flow before the vents.
for (let x = 1.1; x < 9.6; x += .05) {
  const d = bleedSection(x), s = bladeStation(x), chord = s.trailing - s.leading;
  for (let k = 0; k < 40; k++) {
    const a = k / 40 * Math.PI * 2, e = 2 / d.power, c = Math.cos(a), z = d.centreZ + d.halfWidth * Math.sign(c) * Math.abs(c) ** e;
    const u = (z - s.leading) / chord, y = d.halfHeight * Math.abs(Math.sin(a)) ** e;
    assert.ok(u > layup.capFrom && u < layup.capTo && y < bladeHalf(x, u) - layup.skin(x) - layup.cap(x) + 1e-9, `Bleed duct must fit the spar at ${x.toFixed(2)}m`);
  }
  const remaining = vents.reduce((sum, v) => sum + Math.max(0, v.to - Math.max(v.from, x)) * ventThroat, 0);
  assert.ok(d.areaM2 > remaining, `Bleed duct too narrow at ${x.toFixed(2)}m`);
}
// Two vents, each straight and parallel to its run of the cutout, inside the
// blade's thickness, and clear of the rail at every angle.
assert.equal(model.ventPivots.length, 2);
for (const [i, v] of vents.entries()) {
  const edge = x => bladeStation(x).trailing, slope = (edge(v.to) - edge(v.from)) / (v.to - v.from);
  const axis = (ventAxisZ(v.to) - ventAxisZ(v.from)) / (v.to - v.from);
  assert.ok(Math.abs(Math.atan(slope) - Math.atan(axis)) < .1 * Math.PI / 180, 'Vent must run parallel to the cutout');
  for (let x = v.from; x <= v.to; x += .05) {
    assert.ok(ventLip(x) < bladeThickness(x) / 2 && ventRadius(x) < coveRadius(x), `Vent must be embedded at ${x.toFixed(2)}m`);
    assert.ok(ventAxisZ(x) + ventRadius(x) < bladeStation(x).fullTrailing - slot.railChord - .01, 'Vent must leave the cutout open');
  }
  for (const degrees of [-ventLimitDeg, 0, ventLimitDeg]) {
    model.setVent(degrees); model.group.updateMatrixWorld(true);
    const out = new THREE.Vector3(0, 0, 1).transformDirection(model.ventPivots[i].matrixWorld);
    assert.ok(Math.abs(out.y - Math.sin(degrees * Math.PI / 180)) < 1e-9, 'Positive vent angle must turn the exhaust up');
  }
}
// The cove meets the blade edge without a gap.
const covePoints = model.parts.find(part => part.name === 'Vent cove').geometry.getAttribute('position');
for (const x of [7.4, 8.5]) {
  const edge = []; for (let i = 0; i < shell.count; i++) if (Math.abs(shell.getX(i) - x) < 1e-4 && Math.abs(shell.getZ(i) - bladeStation(x).trailing) < 1e-6) edge.push(shell.getY(i));
  assert.ok(Math.abs(Math.max(...edge) - ventLip(x)) < 1e-5 && Math.abs(Math.min(...edge) + ventLip(x)) < 1e-5, `Cove must meet the blade at ${x}m`);
}
assert.ok(Math.abs(covePoints.getY(0) - ventLip(slot.start + .001)) < 1e-6);
model.setVent(500); assert.equal(model.vent, ventLimitDeg); model.setVent(0); model.group.updateMatrixWorld(true);
// The slot is empty space all the way through. A ray must still hit either side.
for (const x of [6.5, 8, 9, 9.9]) {
  const trailing = bladeStation(x).fullTrailing;
  const hits = z => new THREE.Raycaster(new THREE.Vector3(x, .5, z), new THREE.Vector3(0, -1, 0))
    .intersectObject(model.group, true).filter(hit => hit.object.isMesh);
  assert.equal(hits(trailing - .03).length, 0, `Open tip slot at ${x}m`);
  assert.ok(hits(trailing - .006).length > 0, `Solid outer rail at ${x}m`);
  assert.ok(hits(trailing - .08).length > 0, `Solid blade at ${x}m`);
}
// The cowl encloses the ball without touching it except at its seat, keeps the
// proportions measured from the mesh, and leaves the fold pin well outside.
const inBall = new THREE.Vector3(), { ballRadius, cowlRadius, coneFrom, mouthAt, mouthRadius, pinReach } = rootMount;
for (const name of ['Cowl cone', 'Cowl cover cone', 'Cowl dome']) {
  const at = model.parts.find(part => part.name === name).geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) assert.ok(Math.hypot(at.getX(i) + pinReach, at.getY(i), at.getZ(i)) > ballRadius + .01, `${name} must clear the ball`);
}
for (const [value, share] of [[coneFrom, .35], [mouthAt, 1.10], [mouthRadius, .48], [pinReach, 1.84]])
  assert.ok(Math.abs(value / cowlRadius - share) < .02, 'Root must keep the proportions of the reference mesh');
const socket = model.group.getObjectByName('Flared root cowl');
const socketBox = new THREE.Box3().setFromObject(socket);
const point = new THREE.Vector3();
const covers=['Upper','Lower'].map(name=>model.group.getObjectByName(`${name} clevis shroud cover`));
const coverBounds=covers.map(cover=>new THREE.Box3().setFromObject(cover));
const coverSide=covers[0].material.side;
covers[0].material.side=THREE.DoubleSide;
for (let degrees = 0; degrees <= 90; degrees += 5) {
  model.setPose(degrees);
  const tip = model.wing.localToWorld(new THREE.Vector3(10, 0, 0));
  assert.ok(Math.abs(tip.length() - 10) < 1e-8, 'Folding must preserve the ten metre root-to-tip span');
  assert.ok(Math.abs(tip.x - 10 * Math.cos(degrees * Math.PI / 180)) < 1e-8);
  assert.ok(Math.abs(tip.z - 10 * Math.sin(degrees * Math.PI / 180)) < 1e-8);
  model.wing.traverse(object => {
    if (!object.isMesh || object.isInstancedMesh) return;
    const positions = object.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i += 3) {
      point.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
      assert.ok(inBall.copy(point).setX(point.x + pinReach).length() > cowlRadius, `Wing must clear the cowl dome at ${degrees}°`);
      assert.ok(!socketBox.containsPoint(point), `Wing must clear the socket at ${degrees}°: ${object.name}`);
    }
  });
  // Check the moving root against the actual hollow cover walls as well as
  // the socket. Even crossings mean the point lies outside the thin shell.
  model.foldPivot.traverse(object=>{
    if(!object.isMesh||object.isInstancedMesh)return;
    const positions=object.geometry.getAttribute('position');
    for(let i=0;i<positions.count;i+=3){
      point.fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld);
      covers.forEach((cover,index)=>{
        if(!coverBounds[index].containsPoint(point))return;
        const hits=new THREE.Raycaster(point.clone(),new THREE.Vector3(0,index===0?1:-1,0)).intersectObject(cover,false);
        const distances=[];for(const hit of hits)if(!distances.some(d=>Math.abs(d-hit.distance)<1e-6))distances.push(hit.distance);
        assert.equal(distances.length%2,0,`Moving root must clear ${cover.name} at ${degrees}°: ${object.name}`);
      });
    }
  });
}
// Fully stowed: blade straight aft, and the ball has rolled its trailing edge up.
const stowed = stowPose(1); model.setPose(stowed.foldDeg); model.setBall(stowed.ballDeg);
const axis = (x, z) => new THREE.Vector3(x, 0, z).transformDirection(model.wing.matrixWorld);
assert.ok(axis(1, 0).z > 1 - 1e-9 && Math.abs(axis(0, 1).y - Math.sin(stowBallDeg * Math.PI / 180)) < 1e-9, 'Stowed wing must point aft, trailing edge up');
assert.ok(model.group.localToWorld(new THREE.Vector3(-pinReach, 0, 0)).distanceTo(new THREE.Vector3(-pinReach, 0, 0)) < 1e-9, 'The ball must turn about its own centre');
model.setBall(0);
covers[0].material.side=coverSide;
model.setPose(0);
for (const mode of ['clay', 'xray', 'material']) model.setMaterial(mode);
assert.ok(model.parts.every(part => part.material === part.userData.originalMaterial));
console.log(`Wing CAD geometry checks passed: ${meshes} meshes, ${vertices.toLocaleString()} vertices; ${model.area.planformM2.toFixed(5)}m² planform, 10m span, 0.40/0.20m chord, real tip opening, upper/lower shrouds, 19 fold positions, socket/shroud clearance and material restoration.`);
console.log(`Structure: ${properties.bladeMassKg.toFixed(1)}kg blade + ${properties.armMassKg.toFixed(1)}kg arm, ${properties.inertiaKgM2.toFixed(0)}kg·m² about the pin, first bending ${properties.firstBendingHz.toFixed(1)}Hz.`);
