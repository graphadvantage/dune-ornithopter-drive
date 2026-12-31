import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

// Test the app's framing/navigation bridge independently of WebGL and the
// upstream OrbitControls implementation. User gestures are camera/target events.
class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  copy(v) { return this.set(v.x, v.y, v.z); }
  add(v) { return this.set(this.x + v.x, this.y + v.y, this.z + v.z); }
  sub(v) { return this.set(this.x - v.x, this.y - v.y, this.z - v.z); }
  subVectors(a, b) { return this.copy(a).sub(b); }
  multiplyScalar(s) { return this.set(this.x * s, this.y * s, this.z * s); }
  length() { return Math.hypot(this.x, this.y, this.z); }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  lerp(v, t) { return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t, this.z + (v.z - this.z) * t); }
  setFromSphericalCoords(r, phi, theta) { return this.set(r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.cos(theta)); }
}
class Spherical {
  setFromVector3(v) { this.radius = v.length(); this.theta = Math.atan2(v.x, v.z); this.phi = Math.acos(Math.max(-1, Math.min(1, v.y / this.radius))); return this; }
}
class Controls {
  constructor(camera) { this.camera = camera; this.target = new Vector3(); this.listeners = new Map(); }
  getDistance() { return this.camera.position.distanceTo(this.target); }
  addEventListener(type, listener) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(listener); }
  removeEventListener(type, listener) { this.listeners.get(type)?.delete(listener); }
  emit(type) { this.listeners.get(type)?.forEach(listener => listener()); }
  update() { this.camera.lookAt(this.target); this.emit("change"); }
  dispose() { this.disposed = true; }
}
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("const createViewportNavigation ="), end = html.indexOf("// End viewport navigation.", start);
assert.ok(start >= 0 && end > start);
const createNavigation = vm.runInNewContext(`${html.slice(start, end)}\ncreateViewportNavigation;`, {
  THREE: { Vector3, Spherical, MathUtils: { clamp: (x, a, b) => Math.max(a, Math.min(b, x)) } }, OrbitControls: Controls
});
const near = (a, b, tolerance = 1e-7) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
const nearVector = (a, b) => ["x", "y", "z"].forEach(key => near(a[key], b[key]));
function setup() {
  const camera = { position: new Vector3(), far: 260, lookAt(target) { this.focus = target.clone(); }, updateProjectionMatrix() {}, updateMatrixWorld() {} };
  const center = new Vector3(2, 1, -3);
  let fit = 10;
  const framing = () => ({ idealRadius: fit, minRadius: fit * 0.36, maxRadius: fit * 2.5, depthBehindCenter: 4 });
  const nav = createNavigation(camera, {}, center, framing(), framing);
  return { camera, center, nav, setFit: value => { fit = value; } };
}
function pan(nav, camera, vector) {
  nav.controls.emit("start");
  camera.position.add(vector); nav.controls.target.add(vector);
  nav.controls.emit("change"); nav.controls.emit("end");
}
function zoom(nav, camera, factor) {
  nav.controls.emit("start");
  camera.position.sub(nav.controls.target).multiplyScalar(factor).add(nav.controls.target);
  nav.controls.emit("change"); nav.controls.emit("end");
}

test("manual pan persists through automatic centering, model growth, and settled frames", () => {
  const { camera, center, nav, setFit } = setup(), panned = new Vector3(4, -2, 1);
  pan(nav, camera, panned);
  const orientation = new Spherical().setFromVector3(camera.position.clone().sub(nav.controls.target));
  setFit(30);
  const newCenter = new Vector3(10, 3, 2);
  for (let i = 0; i < 150; i++) {
    nav.update(newCenter, 1 / 60);
    nearVector(nav.controls.target.clone().sub(center), panned);
  }
  nearVector(center, newCenter);
  near(nav.controls.getDistance(), 30);
  const after = new Spherical().setFromVector3(camera.position.clone().sub(nav.controls.target));
  near(after.theta, orientation.theta); near(after.phi, orientation.phi);
});

test("auto tracking waits during a gesture and resumes without resetting the user's target offset", () => {
  const { camera, center, nav } = setup(), original = center.clone(), offset = new Vector3(-3, 2, 0);
  nav.controls.emit("start"); camera.position.add(offset); nav.controls.target.add(offset); nav.controls.emit("change");
  const destination = new Vector3(15, 4, -2);
  for (let i = 0; i < 20; i++) nav.update(destination, 1 / 60);
  nearVector(center, original);
  nav.controls.emit("end");
  for (let i = 0; i < 150; i++) nav.update(destination, 1 / 60);
  nearVector(center, destination); nearVector(nav.controls.target.clone().sub(center), offset);
});

test("manual zoom survives auto framing and panning cannot become cumulative zoom", () => {
  const { camera, center, nav, setFit } = setup();
  zoom(nav, camera, 0.6); near(nav.controls.getDistance(), 6);
  pan(nav, camera, new Vector3(5, 1, -2));
  setFit(20);
  for (let i = 0; i < 150; i++) nav.update(center, 1 / 60);
  near(nav.controls.getDistance(), 12);
  for (let i = 0; i < 150; i++) nav.update(center, 1 / 60);
  near(nav.controls.getDistance(), 12);
});

test("all camera presets reset pan and zoom and reach their original orientations", () => {
  const { camera, center, nav } = setup();
  for (const [name, theta, phi] of [["assembly", 0.62, 1.05], ["cutaway", 0.85, 1.12], ["top", Math.PI / 2, Math.PI / 2 - 0.08]]) {
    pan(nav, camera, new Vector3(4, 2, 1)); zoom(nav, camera, 0.6);
    nav.setPreset(name);
    for (let i = 0; i < 150; i++) nav.update(center, 1 / 60);
    nearVector(nav.controls.target, center); near(nav.controls.getDistance(), 10);
    const view = new Spherical().setFromVector3(camera.position.clone().sub(center));
    near(view.theta, theta); near(view.phi, phi);
  }
});

test("new user input interrupts a preset transition and disposal releases controls", () => {
  const { camera, center, nav } = setup();
  nav.setPreset("top"); nav.update(center, 1 / 60);
  const userView = { theta: -0.5, phi: 0.8 };
  nav.controls.emit("start");
  camera.position.copy(center).add(new Vector3().setFromSphericalCoords(10, userView.phi, userView.theta));
  nav.controls.emit("change"); nav.controls.emit("end");
  for (let i = 0; i < 100; i++) nav.update(center, 1 / 60);
  const view = new Spherical().setFromVector3(camera.position.clone().sub(center));
  near(view.theta, userView.theta); near(view.phi, userView.phi);
  nav.dispose(); assert.equal(nav.controls.disposed, true);
  assert.ok([...nav.controls.listeners.values()].every(listeners => listeners.size === 0));
});

test("holding framing preserves pan, distance and view across stow-sized bounds changes", () => {
  const {nav,camera,center,setFit}=setup();
  pan(nav,camera,new Vector3(3,-2,1));zoom(nav,camera,1.2);
  const before=camera.position.clone(),target=nav.controls.target.clone();
  nav.setAutomaticFraming(false);setFit(100);
  for(let i=0;i<200;i++)nav.update(new Vector3(50,-30,20),.02);
  nearVector(camera.position,before);nearVector(nav.controls.target,target);
  pan(nav,camera,new Vector3(1,0,0));const manual=camera.position.clone();
  nav.update(new Vector3(-100,0,100),.02);nearVector(camera.position,manual);
  nav.setPreset('assembly');nav.update(center,.02);
  assert.ok(camera.position.distanceTo(manual)>.01);
});
test("holding the view cancels an unfinished camera preset", () => {
  const {nav,camera,center}=setup();nav.setPreset('top');
  nav.setAutomaticFraming(false);const before=camera.position.clone();
  for(let i=0;i<100;i++)nav.update(center,.02);nearVector(camera.position,before);
});
