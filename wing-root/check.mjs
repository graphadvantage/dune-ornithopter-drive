import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';

// Canvas is only used to create the procedural material; geometry is real Three.js.
globalThis.document = { createElement: () => ({ width: 128, height: 128,
  getContext: () => ({ fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }) }) };
const { createWingAssembly, bladeStation } = await import('./model.js');
const { airLoadMoment, bladeThickness, sectionAt, wingProperties } = await import('./structure.js');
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
  .intersectObject(model.group,true).filter(hit=>hit.object.isMesh);
assert.equal(sideOpening.length,0,'Central clevis side gap must remain open');
// The slot is empty space all the way through. A ray must still hit either side.
for (const x of [6.5, 8, 9, 9.9]) {
  const trailing = bladeStation(x).fullTrailing;
  const hits = z => new THREE.Raycaster(new THREE.Vector3(x, .5, z), new THREE.Vector3(0, -1, 0))
    .intersectObject(model.group, true).filter(hit => hit.object.isMesh);
  assert.equal(hits(trailing - .03).length, 0, `Open tip slot at ${x}m`);
  assert.ok(hits(trailing - .006).length > 0, `Solid outer rail at ${x}m`);
  assert.ok(hits(trailing - .08).length > 0, `Solid blade at ${x}m`);
}
const socket = model.group.getObjectByName('Flared root socket');
const socketBox = new THREE.Box3().setFromObject(socket);
const point = new THREE.Vector3();
const covers=['Upper','Lower'].map(name=>model.group.getObjectByName(`${name} clevis shroud cover`));
const coverBounds=covers.map(cover=>new THREE.Box3().setFromObject(cover));
const coverSide=covers[0].material.side;
covers[0].material.side=THREE.DoubleSide;
for (let degrees = 0; degrees <= 90; degrees += 5) {
  model.setPose(degrees, 0);
  const tip = model.wing.localToWorld(new THREE.Vector3(10, 0, 0));
  assert.ok(Math.abs(tip.length() - 10) < 1e-8, 'Folding must preserve the ten metre root-to-tip span');
  assert.ok(Math.abs(tip.x - 10 * Math.cos(degrees * Math.PI / 180)) < 1e-8);
  assert.ok(Math.abs(tip.z - 10 * Math.sin(degrees * Math.PI / 180)) < 1e-8);
  model.wing.traverse(object => {
    if (!object.isMesh || object.isInstancedMesh) return;
    const positions = object.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i += 3) {
      point.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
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
covers[0].material.side=coverSide;
model.setPose(0, 0);
for (const mode of ['clay', 'xray', 'material']) model.setMaterial(mode);
assert.ok(model.parts.every(part => part.material === part.userData.originalMaterial));
console.log(`Wing CAD geometry checks passed: ${meshes} meshes, ${vertices.toLocaleString()} vertices; ${model.area.planformM2.toFixed(5)}m² planform, 10m span, 0.40/0.20m chord, real tip opening, upper/lower shrouds, 19 fold positions, socket/shroud clearance and material restoration.`);
console.log(`Structure: ${properties.bladeMassKg.toFixed(1)}kg blade + ${properties.armMassKg.toFixed(1)}kg arm, ${properties.inertiaKgM2.toFixed(0)}kg·m² about the pin, first bending ${properties.firstBendingHz.toFixed(1)}Hz.`);
