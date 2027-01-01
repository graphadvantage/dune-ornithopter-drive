import * as THREE from './vendor/three.module.js';
import { bladeHalf, bladeOffset, bladeStation, bladeThickness, bleedDuct, bleedOpening, bleedSection, bleedValve, coveRadius, cowlOuter,
  layup, rootMount, slot as cutout, ventAxisZ, ventLimitDeg, ventLip, ventRadius, ventThroat, vents } from './structure.js';
export { bladeStation };

// Metres, Y up, X spanwise, +Z aft. This file has no simulation dependencies.
export const dimensions = Object.freeze({ span: 10, chord: 0.4, tipChord: 0.2,
  pinReach: rootMount.pinReach, pinDiameter: 0.064,
  slotStart: 6.14, slotEnd: 9.965, rootArmEnd: 1.65 });


function carbonTexture() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#939a9d'; ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const cross = (x + y) % 4 < 2;
    ctx.fillStyle = cross ? '#a5adae' : '#899294'; ctx.fillRect(x * 8, y * 8, 8, 8);
    ctx.strokeStyle = cross ? '#b0b7b7' : '#798588'; ctx.lineWidth = 0.7;
    for (let t = 1; t < 8; t += 2) { ctx.beginPath();
      if (cross) { ctx.moveTo(x * 8 + t, y * 8); ctx.lineTo(x * 8 + t, y * 8 + 8); }
      else { ctx.moveTo(x * 8, y * 8 + t); ctx.lineTo(x * 8 + 8, y * 8 + t); } ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas); texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.5, 2.5); texture.anisotropy = 8; texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Default section for small solids; the blade passes its own airfoil and offset.
const slimSection = u => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u*u + 0.2843 * u*u*u - 0.1036 * u*u*u*u);
function loft(stations, bounds, thickness, chordSteps = 32, section = slimSection, offset = () => 0, openEdge = () => false) {
  const positions = [], uvs = [], indices = [], ring = chordSteps * 2;
  stations.forEach((x, i) => {
    const [leading, trailing] = bounds(x), chord = trailing - leading;
    for (let j = 0; j < ring; j++) {
      const side = j < chordSteps ? 1 : -1;
      const t = j < chordSteps ? j / (chordSteps - 1) : 1 - (j - chordSteps) / (chordSteps - 1);
      const u = (1 - Math.cos(Math.PI * t)) / 2;
      // Closed trailing edge; modest carbon shell camber and a sharp perimeter.
      const profile = section(u, x);
      const half = Math.max(0.0007, thickness(x) * profile);
      positions.push(x, offset(x) + 0.008 * chord * Math.sin(Math.PI * u) + side * half, leading + u * chord);
      uvs.push(x * 2.8, u * chord * 2.8);
      if (i < stations.length - 1) {
        if (j === chordSteps - 1 && openEdge((x + stations[i + 1]) / 2)) continue; // the vent cove closes this edge
        const a = i * ring + j, b = i * ring + (j + 1) % ring;
        indices.push(a, b, a + ring, b, b + ring, a + ring);
      }
    }
  });
  for (let j = 1; j < ring - 1; j++) {
    indices.push(0, j + 1, j);
    const a = (stations.length - 1) * ring; indices.push(a, a + j, a + j + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingBox();
  return geometry;
}

// Project the actual closed shell triangles onto the wing's local span/chord
// plane. Top and bottom project twice, so divide their combined area by two.
function projectedShellArea(geometry) {
  const position=geometry.getAttribute('position'),index=geometry.index;
  let twiceProjectedArea=0;
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
    const abX=position.getX(b)-position.getX(a),abZ=position.getZ(b)-position.getZ(a);
    const acX=position.getX(c)-position.getX(a),acZ=position.getZ(c)-position.getZ(a);
    twiceProjectedArea+=Math.abs(abX*acZ-abZ*acX);
  }
  return twiceProjectedArea/4;
}

// Internal spar member between two chord fractions; depths are read inward from
// the skin, so caps and webs follow the blade surface.
function sparMember(stations, from, to, outer, inner, steps = 10) {
  const positions = [], indices = [], ring = 2 * (steps + 1);
  stations.forEach((x, i) => {
    const s = bladeStation(x), chord = s.trailing - s.leading;
    for (let j = 0; j < ring; j++) {
      const top = j <= steps, t = top ? j / steps : (ring - 1 - j) / steps, u = from(chord) + (to(chord) - from(chord)) * t;
      positions.push(x, bladeOffset(x) + 0.008 * chord * Math.sin(Math.PI * u) + (top ? outer : inner)(x, u), s.leading + u * chord);
      if (i < stations.length - 1) { const a = i * ring + j, b = i * ring + (j + 1) % ring; indices.push(a, b, a + ring, b, b + ring, a + ring); }
    }
  });
  const end = (stations.length - 1) * ring;
  for (let j = 1; j < ring - 1; j++) indices.push(0, j + 1, j, end, end + j, end + j + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}

// Surface through matching point rows. Each row is a list of [x, y, z].
function surface(rows, closed = true, caps = false) {
  const size = rows[0].length, indices = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < (closed ? size : size - 1); j++) {
    const a = i * size + j, b = i * size + (j + 1) % size; indices.push(a, a + size, b, b, a + size, b + size);
  }
  if (caps) for (let j = 1; j < size - 1; j++) { const e = (rows.length - 1) * size; indices.push(0, j, j + 1, e, e + j + 1, e + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
  g.setIndex(indices); g.computeVertexNormals(); g.computeBoundingBox(); return g;
}
// Superelliptic duct outline; x may depend on z where a duct end is curved.
function ductRow(x, { halfWidth, halfHeight, centreZ, centreY, power }) {
  return Array.from({ length: 40 }, (_, k) => {
    const a = k / 40 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / power;
    const z = centreZ + halfWidth * Math.sign(c) * Math.abs(c) ** e;
    return [typeof x === 'function' ? x(z) : x, centreY + halfHeight * Math.sign(s) * Math.abs(s) ** e, z];
  });
}
// Blade shell point height at a chord fraction, without the skin's sign.
const camber = (x, u) => { const s = bladeStation(x); return bladeOffset(x) + 0.008 * (s.trailing - s.leading) * Math.sin(Math.PI * u); };
// Turning vent tube along local X: a thick wall with a nozzle that narrows from
// the bore to its throat and opens again toward the outside.
const nozzleHalf = 20 * Math.PI / 180, ventWall = 0.0028;
function ventTube(length, radiusAt) {
  const steps = 44;
  return surface([0, length].map(x => {
    const r = radiusAt(x), inner = r - ventWall, throat = Math.asin(ventThroat / 2 / inner), row = [];
    for (let k = 0; k <= steps; k++) { const a = nozzleHalf + k / steps * 2 * (Math.PI - nozzleHalf); row.push([x, r * Math.sin(a), r * Math.cos(a)]); }
    for (let k = steps; k >= 0; k--) { const a = throat + k / steps * 2 * (Math.PI - throat); row.push([x, inner * Math.sin(a), inner * Math.cos(a)]); }
    return row;
  }));
}
// Crossed ribbons that show where the exhaust goes. Colour and dashes are
// illustrative; length follows how far the joint lets bleed air through.
function createExhaust() {
  const steps = 26, lines = vents.flatMap(v => { const n = Math.round((v.to - v.from) / 0.17); return Array.from({ length: n }, (_, i) => v.from + (i + .5) * (v.to - v.from) / n); });
  const count = lines.length * 2 * steps * 2, position = new THREE.BufferAttribute(new Float32Array(count * 3), 3), colour = new THREE.BufferAttribute(new Float32Array(count * 4), 4), index = [];
  for (let strip = 0; strip < lines.length * 2; strip++) for (let i = 0; i < steps - 1; i++) { const a = (strip * steps + i) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', position); geometry.setAttribute('color', colour); geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  mesh.name = 'Vent exhaust streamlines'; mesh.raycast = () => {}; mesh.frustumCulled = false;
  const hot = new THREE.Color(0xd9480f), cool = new THREE.Color(0x2f7fb5), tint = new THREE.Color();
  // ventRad turns the exhaust up from straight aft; time in seconds moves the dashes.
  mesh.userData.update = (ventRad, opening, time) => {
    mesh.visible = mesh.userData.shown !== false && opening > 0.01;
    if (!mesh.visible) return;
    const reach = 0.25 + 0.75 * opening, up = Math.sin(ventRad), aft = Math.cos(ventRad); let v = 0;
    lines.forEach((x, line) => { for (const upright of [0, 1]) for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1), d = 0.85 * reach * t, start = ventRadius(x) * 0.9, wide = 0.0035 + 0.007 * t;
      // The jet leaves along the nozzle, then is bent aft by the passing air.
      const bend = 0.34 * d * d, y = up * (start + d * (1 - 0.3 * t)), z = ventAxisZ(x) + aft * (start + d) + bend * Math.abs(up);
      const dash = 0.45 + 0.55 * Math.sin((t * 3.2 - time * 1.9 + line * 0.19) * Math.PI * 2) ** 2;
      const alpha = opening * (1 - t) ** 0.7 * dash * 0.95; tint.copy(hot).lerp(cool, Math.min(1, t * 1.25));
      for (const side of [-1, 1]) { const w = side * wide;
        position.setXYZ(v, upright ? x : x + w, y + (upright ? w * aft : 0), z - (upright ? w * up : 0)); colour.setXYZW(v++, tint.r, tint.g, tint.b, alpha); }
    } });
    position.needsUpdate = colour.needsUpdate = true;
  };
  mesh.userData.update(0, 1, 0); return mesh;
}

function plateGeometry(points, depth, top, bevel = 0.006, holes = []) {
  const shape = new THREE.Shape(); points.forEach(([x, z], i) => i ? shape.lineTo(x, z) : shape.moveTo(x, z)); shape.closePath();
  for (const hole of holes) shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0,
    bevelSegments: 3, steps: 1, bevelSize: bevel, bevelThickness: bevel, curveSegments: 16 });
  g.rotateX(Math.PI / 2); g.translate(0, top, 0); g.computeVertexNormals(); return g;
}

function capsuleHole(x0, x1, z, radius) {
  const path = new THREE.Path(); path.moveTo(x0, z - radius); path.lineTo(x1, z - radius);
  path.absarc(x1, z, radius, -Math.PI / 2, Math.PI / 2, false); path.lineTo(x0, z + radius);
  path.absarc(x0, z, radius, Math.PI / 2, Math.PI * 1.5, false); return path;
}

// A hollow half-capsule fairing, open along the side of the clevis. Its rounded
// forward nose encloses the pin cap without closing the central articulation gap.
function clevisShroudGeometry() {
  const radius = .145, noseX = .07, baseY = .054, crown = .118, wall = .006;
  const sections = [-.372,-.34,-.3,-.2,-.1,0,.07];
  for(let i=1;i<=24;i++)sections.push(noseX+radius*Math.sin(i/24*Math.PI/2));
  const positions=[],indices=[],steps=40,ring=2*(steps+1);
  sections.forEach((x,station)=>{
    const width=Math.max(.0001,x<=noseX?radius:Math.sqrt(Math.max(0,radius*radius-(x-noseX)**2)));
    const rise=crown*width/radius,innerScale=Math.max(.12,1-wall/Math.max(width,wall));
    for(let layer=0;layer<2;layer++)for(let j=0;j<=steps;j++){
      const angle=(layer===0?j:steps-j)/steps*Math.PI,scale=layer===0?1:innerScale;
      positions.push(x,baseY+rise*scale*Math.sin(angle),width*scale*Math.cos(angle));
    }
    if(station<sections.length-1)for(let j=0;j<ring;j++){
      const a=station*ring+j,b=station*ring+(j+1)%ring;
      indices.push(a,a+ring,b,b,a+ring,b+ring);
    }
  });
  for(let j=1;j<ring-1;j++){
    indices.push(0,j,j+1);
    const a=(sections.length-1)*ring;indices.push(a,a+j+1,a+j);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();return g;
}

export function createWingAssembly() {
  const group = new THREE.Group(); group.name = 'WR-01 wing and folding root';
  const weave = carbonTexture();
  const material = {
    shell: new THREE.MeshStandardMaterial({ color: 0x65717b, metalness: 0.78, roughness: 0.31 }),
    arm: new THREE.MeshStandardMaterial({ color: 0x343e41, metalness: 0.65, roughness: 0.37 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x344047, map: weave, bumpMap: weave, bumpScale: 0.00032, metalness: 0.48, roughness: 0.4 }),
    lower: new THREE.MeshStandardMaterial({ color: 0x293439, metalness: 0.48, roughness: 0.44 }),
    edge: new THREE.MeshStandardMaterial({ color: 0x192326, metalness: 0.65, roughness: 0.3 }),
    titanium: new THREE.MeshStandardMaterial({ color: 0xaeb5b4, metalness: 0.92, roughness: 0.29 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x9d8b68, metalness: 0.83, roughness: 0.33 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x101918, metalness: 0.03, roughness: 0.78 }),
    recess: new THREE.MeshStandardMaterial({ color: 0x10191b, metalness: 0.35, roughness: 0.45 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x303b41, metalness: 0.55, roughness: 0.4 }),
    bleed: new THREE.MeshStandardMaterial({ color: 0xb87545, metalness: 0.72, roughness: 0.36, side: THREE.DoubleSide }),
    vent: new THREE.MeshStandardMaterial({ color: 0xc39a6c, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }),
    cove: new THREE.MeshStandardMaterial({ color: 0x151d1f, metalness: 0.4, roughness: 0.55, side: THREE.DoubleSide })
  };
  const parts = [], edgeObjects = [], explodeParts = [];
  function mesh(parent, name, geometry, mat) {
    const m = new THREE.Mesh(geometry, mat); m.name = name; m.castShadow = m.receiveShadow = true;
    m.userData.originalMaterial = mat; parent.add(m); parts.push(m); return m;
  }
  function box(parent, name, size, at, mat, bevel = 0) {
    if (bevel) return mesh(parent, name, plateGeometry([[at[0]-size[0]/2,at[2]-size[2]/2],[at[0]+size[0]/2,at[2]-size[2]/2],
      [at[0]+size[0]/2,at[2]+size[2]/2],[at[0]-size[0]/2,at[2]+size[2]/2]],size[1],at[1]+size[1]/2,bevel),mat);
    const m = mesh(parent, name, new THREE.BoxGeometry(...size), mat); m.position.set(...at); return m;
  }
  function cylinder(parent, name, radius, length, at, axis, mat, segments = 48) {
    const g = new THREE.CylinderGeometry(radius, radius, length, segments);
    if (axis === 'x') g.rotateZ(-Math.PI/2); if (axis === 'z') g.rotateX(Math.PI/2);
    const m = mesh(parent, name, g, mat); m.position.set(...at); return m;
  }
  function ring(parent, name, outer, inner, length, at, axis, mat) {
    const profile = [[inner,-length/2],[outer,-length/2],[outer,length/2],[inner,length/2],[inner,-length/2]];
    const g = new THREE.LatheGeometry(profile.map(([r,x])=>new THREE.Vector2(r,x)), 80);
    if (axis === 'x') g.rotateZ(-Math.PI/2); if (axis === 'z') g.rotateX(Math.PI/2);
    const m = mesh(parent,name,g,mat); m.position.set(...at); return m;
  }
  function line(parent, name, points, color = 0x151d1f, radius = 0.0016) {
    if (radius) {
      const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)), false, 'centripetal');
      return mesh(parent,name,new THREE.TubeGeometry(curve,Math.max(8,points.length*5),radius,5,false),material.edge);
    }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(...p))),new THREE.LineBasicMaterial({color})); l.name=name;parent.add(l);return l;
  }
  function bolt(parent, at, axis = 'y', radius = 0.009) {
    const m = cylinder(parent, 'Recessed hex fastener', radius, radius*.55, at, axis, material.titanium, 6);
    const center = at.slice(); center[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += radius*.28;
    cylinder(parent,'Fastener socket',radius*.43,radius*.08,center,axis,material.recess,6); return m;
  }
  function exploded(part, direction) { explodeParts.push({part,base:part.position.clone(),direction:new THREE.Vector3(...direction)}); }

  // The ball that the drive rollers turn. Everything else here rides on it.
  const {ballRadius,pinReach,cowlRadius,coneFrom,splitAt,mouthAt,mouthRadius}=rootMount, ballX=x=>x-pinReach;
  const ball = new THREE.Group(); ball.name = 'Drive ball'; group.add(ball);
  mesh(ball,'Ball joint sphere',new THREE.SphereGeometry(ballRadius,64,48),material.arm).position.x=ballX(0);
  exploded(ball,[-.62,0,0]);
  // Hollow cowl over the ball: a dome that runs into a cone. The front part is
  // seated on the ball; the rear cover can be taken off to show the drive.
  const socket = new THREE.Group(); socket.name = 'Flared root cowl'; group.add(socket);
  const cover = new THREE.Group(); cover.name = 'Cowl rear cover'; socket.add(cover);
  const wall=.015, shell=(parent,name,from,to,steps)=>{
    const at=Array.from({length:steps+1},(_,i)=>from+(to-from)*i/steps);
    const outer=at.map(x=>[cowlOuter(x),x]), inner=at.map(x=>[Math.max(.001,cowlOuter(x)-wall*(x<0?cowlRadius/Math.max(.05,cowlOuter(x)):1.16)),x]).reverse();
    const g=new THREE.LatheGeometry([...outer,...inner,outer[0]].map(([r,x])=>new THREE.Vector2(r,ballX(x))),128);g.rotateZ(-Math.PI/2);
    return mesh(parent,name,g,material.shell);};
  shell(socket,'Cowl cone',splitAt,mouthAt,1);
  shell(cover,'Cowl cover cone',coneFrom,splitAt-.001,1);
  // Dome, thickness measured along the radius, open at the back for the bleed feed.
  const domeEnd=Math.acos(coneFrom/cowlRadius), domeStart=Math.PI-.16, domeArc=r=>Array.from({length:49},(_,i)=>{const a=domeStart+(domeEnd-domeStart)*i/48;return[r*Math.sin(a),r*Math.cos(a)];});
  const dome=new THREE.LatheGeometry([...domeArc(cowlRadius),...domeArc(cowlRadius-wall).reverse(),domeArc(cowlRadius)[0]].map(([r,x])=>new THREE.Vector2(r,ballX(x))),128);dome.rotateZ(-Math.PI/2);
  mesh(cover,'Cowl dome',dome,material.arm);
  ring(cover,'Cowl rim band',cowlOuter(coneFrom)+.003,cowlOuter(coneFrom)-.012,.012,[ballX(coneFrom),0,0],'x',material.edge);
  ring(socket,'Cowl seat on the ball',cowlOuter(splitAt+.018)-.014,Math.sqrt(ballRadius**2-(splitAt+.018)**2)-.002,.012,[ballX(splitAt+.012),0,0],'x',material.arm);
  ring(socket,'Cowl mouth lip',mouthRadius+.002,mouthRadius-.017,.014,[ballX(mouthAt-.004),0,0],'x',material.titanium);
  // The long rounded recesses seen on each face of the reference cowl.
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2+Math.PI/4, on=x=>new THREE.Vector3(ballX(x),cowlOuter(x)*Math.cos(a),cowlOuter(x)*Math.sin(a));
    const a0=on(splitAt+.02), a1=on(mouthAt-.035);
    const center=a0.clone().add(a1).multiplyScalar(.5), direction=a1.clone().sub(a0);
    const slot=mesh(socket,'Axial cowl recess',new THREE.CapsuleGeometry(.0045,direction.length()-.009,4,8),material.recess);
    slot.position.copy(center);slot.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
    const rail=slot.clone();rail.geometry=slot.geometry.clone();rail.material=material.titanium;
    rail.scale.set(1.35,1.02,1.35);rail.position.addScaledVector(new THREE.Vector3(0,Math.cos(a),Math.sin(a)),-.0022);
    rail.userData.originalMaterial=material.titanium;socket.add(rail);parts.push(rail);
  }
  exploded(socket,[-.31,0,0]);
  const fixed = new THREE.Group(); fixed.name='Root clevis on the ball';group.add(fixed);
  cylinder(fixed,'Clevis trunnion',.112,.1,[-.315,0,0],'x',material.arm,64);
  ring(fixed,'Trunnion retaining ring',.12,.107,.02,[-.285,0,0],'x',material.bronze);
  const cheek=[[-.35,-.108],[-.12,-.125],[.045,-.125],[.133,-.073],[.15,0],[.133,.073],[.045,.125],[-.35,.108]];
  const relief=capsuleHole(-.28,-.13,0,.025);
  mesh(fixed,'Upper clevis cheek',plateGeometry(cheek,.037,.093,.008,[relief]),material.arm);
  mesh(fixed,'Lower clevis cheek',plateGeometry(cheek,.037,-.057,.008,[capsuleHole(-.28,-.13,0,.025)]),material.arm);
  for(const y of [-.098,.098]){ring(fixed,'Pin thrust washer',.051,.032,.009,[0,y,0],'y',material.bronze);}
  const pin = new THREE.Group();pin.name='Vertical folding pin';group.add(pin);
  // The pin swells into a ported barrel between the cheeks. It stays with the
  // fixed clevis, so turning the eye around it shuts the bleed window.
  const valve=bleedValve;
  for(const side of [1,-1]){cylinder(pin,'Hinge pin',.032,.091,[0,side*.0805,0],'y',material.titanium,64);
    cylinder(pin,'Bleed valve barrel end',valve.barrelRadius,.007,[0,side*(valve.halfHeight+.0035),0],'y',material.titanium,64);}
  const cut=Math.asin(valve.halfWidth/valve.barrelRadius),arc=(radius,from,to,steps=28)=>Array.from({length:steps+1},(_,i)=>{const a=from+(to-from)*i/steps;return[radius*Math.cos(a),radius*Math.sin(a)];});
  for(const side of [1,-1])mesh(pin,'Bleed valve barrel side',plateGeometry(arc(valve.barrelRadius,side*cut,side*(Math.PI-cut)),valve.halfHeight*2,valve.halfHeight,0),material.titanium);
  cylinder(pin,'Upper pin cap',.043,.016,[0,.131,0],'y',material.arm,48);
  cylinder(pin,'Lower pin cap',.041,.014,[0,-.131,0],'y',material.arm,48);
  bolt(pin,[0,.142,0],'y',.017);exploded(pin,[0,.36,0]);
  for(const x of [-.30,-.20])for(const z of [-.068,.068])bolt(fixed,[x,.103,z],'y',.008);
  // The reference has curved covers above AND below the exposed clevis, rather
  // than bare cheek plates. They stay with the clevis; the tongue folds in
  // the open band between them.
  const coverGeometry=clevisShroudGeometry();
  mesh(fixed,'Upper clevis shroud cover',coverGeometry,material.arm);
  const lowerCover=mesh(fixed,'Lower clevis shroud cover',coverGeometry.clone(),material.arm);
  lowerCover.scale.y=-1;
  const foldPivot = new THREE.Group();foldPivot.name='Fold axis — vertical pin';group.add(foldPivot);
  // The moving eye: upper and lower plates and two side walls around the bleed
  // channel. It runs into the root tongue.
  const eye=valve.eyeRadius,bore=valve.barrelRadius+.0015,neck=.072,join=Math.asin(neck/eye),end=.215;
  const eyePlate=()=>{const hole=new THREE.Path();hole.absarc(0,0,bore,0,Math.PI*2,true);
    return plateGeometry([...arc(eye,join,Math.PI*2-join,48),[end,-.076],[end,.076]],.008,0,0,[hole]);};
  for(const [name,top] of [['Upper',.036],['Lower',-.028]]){const plate=mesh(foldPivot,`${name} eye plate`,eyePlate(),material.shell);plate.position.y=top;}
  const channelOut=Math.asin(valve.halfWidth/eye),channelIn=Math.asin(valve.halfWidth/bore);
  for(const side of [1,-1])mesh(foldPivot,'Bleed valve eye wall',plateGeometry([...arc(eye,side*(Math.PI-channelOut),side*join),[end,side*.076],[end,side*valve.halfWidth],
    ...arc(bore,side*channelIn,side*(Math.PI-channelIn))],valve.halfHeight*2,valve.halfHeight,0),material.shell);
  for(const side of [1,-1])ring(pin,'Bleed valve face seal',bore,valve.barrelRadius-.004,.0015,[0,side*.0355,0],'y',material.bronze);
  // Bleed duct on the ball side: in at the back, through the ball and trunnion to the eye.
  const box4={halfWidth:valve.halfWidth,halfHeight:valve.halfHeight,centreZ:0,centreY:0,power:8},round={halfWidth:.032,halfHeight:.032,centreZ:0,centreY:0,power:2};
  const bleedParts=[];
  const duct=(parent,name,rows)=>{const m=mesh(parent,name,surface(rows),material.bleed);bleedParts.push(m);return m;};
  duct(fixed,'Bleed duct, mount side',[ductRow(ballX(-cowlRadius),round),ductRow(-.34,round),ductRow(-.24,box4),ductRow(z=>-Math.sqrt(Math.max(0,(eye+.0015)**2-z*z)),box4)]);
  ring(fixed,'Bleed inlet flange',.05,.0322,.012,[ballX(-cowlRadius+.006),0,0],'x',material.bronze);
  duct(foldPivot,'Bleed duct, moving eye',[ductRow(z=>Math.sqrt(Math.max(0,eye**2-z*z)),{...box4,halfWidth:.0295,halfHeight:.0275}),ductRow(.17,{...box4,halfWidth:.0295,halfHeight:.0275}),ductRow(bleedDuct.from-.002,round)]);
  const wing = new THREE.Group();wing.name='Ten metre wing';foldPivot.add(wing);
  // Solid tongue from the eye to the arm: the wing turns only at the pin and the ball.
  mesh(foldPivot,'Root tongue',plateGeometry([[.212,-.072],[.37,-.08],[.37,.08],[.212,.072]],.086,.043,.004),material.arm);

  // Reference root arm: bevelled overlapping cheeks, undercut side rail, fine transverse ribs.
  const rootArm = new THREE.Group();rootArm.name='Ribbed tapered root arm';wing.add(rootArm);
  const armOutline=[[.35,-.088],[.51,-.096],[1.44,-.076],[1.63,-.081],[1.7,-.049],[1.7,.048],[1.61,.081],[1.40,.074],[.49,.105],[.35,.083]];
  mesh(rootArm,'Root structural box',plateGeometry(armOutline,.071,.026,.008),material.arm);
  mesh(rootArm,'Upper root cap',plateGeometry(armOutline,.014,.046,.006),material.panel);
  mesh(rootArm,'Lower root cap',plateGeometry(armOutline,.012,-.049,.004),material.lower);
  mesh(rootArm,'Root transition shoulder',plateGeometry([[.32,-.095],[.48,-.102],[.54,-.063],[.54,.082],[.41,.109],[.32,.092]],.018,.063,.004),material.shell);
  line(rootArm,'Upper cap edge',[[.51,.048,.103],[.80,.043,.095],[1.3,.037,.082],[1.59,.039,.082]],0x101918,.0022);
  line(rootArm,'Lower spar reinforcement',[[.48,-.058,.098],[.90,-.055,.084],[1.28,-.044,.074],[1.59,-.036,.069]],0x101918,.0033);
  for(const sign of [-1,1])line(rootArm,'Inset longitudinal channel',[[.55,-.018,sign*.095],[.55,-.039,sign*.095],[1.36,-.028,sign*.077],[1.53,-.018,sign*.076]],0x101918,.0026);
  const ribs=new THREE.InstancedMesh(new THREE.BoxGeometry(.006,.008,.086),material.titanium,72);
  ribs.name='72 transverse cap ribs';const matrix=new THREE.Matrix4();
  for(let i=0;i<72;i++){const x=.57+i*.0128;matrix.makeTranslation(x,.056-((x-.57)/1.0)*.006,-.012);ribs.setMatrixAt(i,matrix);}
  ribs.castShadow=true;rootArm.add(ribs);ribs.userData.originalMaterial=material.titanium;parts.push(ribs);
  for(const x of [.43,1.58])for(const z of [-.066,.061])bolt(rootArm,[x,.064,z],'y',.006);

  const stations=[1.06,1.1,1.3,1.65,2,3.2,4.6,6.1398,6.14,6.1402,7.4,8.5,9.5,9.9648,9.965,9.9652,9.99,10];
  for(const x of [5.94,5.99,6.04,6.09])stations.push(x);
  for(let i=0;i<=120;i++){const x=1.06+i*(8.94/120);if(!stations.some(s=>Math.abs(x-s)<.0003))stations.push(x);}stations.sort((a,b)=>a-b);
  const blade=mesh(wing,'Carbon blade shell with open outer trailing edge',loft(stations,
    x=>{const s=bladeStation(x);return[s.leading,s.trailing];},bladeThickness,32,(u,x)=>bladeHalf(x,u)/bladeThickness(x),bladeOffset,x=>x>cutout.start&&x<cutout.end),material.carbon);
  // Hidden load path: two tapered carbon caps joined by two shear webs.
  const spar=new THREE.Group();spar.name='Internal carbon spar';wing.add(spar);
  const under=(x,u)=>Math.max(.0004,bladeHalf(x,u)-layup.skin(x)),deep=(x,u)=>Math.max(.0002,under(x,u)-layup.cap(x));
  const sparStations=stations.filter(x=>x<=9.6),fraction=value=>()=>value;
  for(const side of [1,-1])mesh(spar,`${side>0?'Upper':'Lower'} spar cap`,sparMember(sparStations,fraction(layup.capFrom),fraction(layup.capTo),
    (x,u)=>side*(side>0?under:deep)(x,u),(x,u)=>side*(side>0?deep:under)(x,u)),material.edge);
  for(const [name,at] of [['Front',layup.capFrom],['Rear',layup.capTo]])mesh(spar,`${name} shear web`,sparMember(sparStations,
    chord=>at-layup.webThickness/2/chord,chord=>at+layup.webThickness/2/chord,x=>deep(x,at),x=>-deep(x,at),1),material.lower);
  // Bleed duct between the caps, then short galleries through the thin tail into
  // the cove that holds each vent.
  const ductStations=[.235,.27,.32,.42,.7,.95,1.0,1.04,1.08,1.2,1.3,1.4,1.5,1.6,1.7,1.75,1.85,2,2.1,2.6,3.2,4,5,6,6.3,7,7.6,8.1,8.5,8.9,9.3,9.6];
  duct(wing,'Bleed duct, arm and spar',ductStations.map(x=>ductRow(x,bleedSection(x))));
  const coveX=[cutout.start+.001,8.5,cutout.end-.001];
  mesh(wing,'Vent cove',surface(coveX.map(x=>{
    const r=coveRadius(x),edge=bladeStation(x).trailing,axis=ventAxisZ(x),from=Math.acos((edge-axis)/r),row=[[x,ventLip(x),edge]];
    for(let k=0;k<=30;k++){const a=from+k/30*2*(Math.PI-from);row.push([x,r*Math.sin(a),axis+r*Math.cos(a)]);}
    row.push([x,-ventLip(x),edge]);return row;}),false),material.cove);
  const galleryEnd=x=>{const s=bladeStation(x);return(ventAxisZ(x)-coveRadius(x)-s.leading)/(s.trailing-s.leading);};
  const galleryHalf=(x,u)=>Math.min(.0055,ventRadius(x)*.55,bladeHalf(x,u)-layup.skin(x)-.0006);
  for(const v of vents){const n=Math.round((v.to-v.from)/.21),step=(v.to-v.from)/n;
    for(let i=0;i<n;i++){const a=v.from+i*step+.015,b=a+step-.03,rows=[];
      for(const u of [0,.25,.5,.75,1]){const at=x=>{const from=layup.capTo+.006,f=from+(galleryEnd(x)-from)*u,s=bladeStation(x);return{z:s.leading+f*(s.trailing-s.leading),h:galleryHalf(x,f),y:camber(x,f)};};
        const p=at(a),q=at(b);rows.push([[a,p.y+p.h,p.z],[b,q.y+q.h,q.z],[b,q.y-q.h,q.z],[a,p.y-p.h,p.z]]);}
      bleedParts.push(mesh(wing,'Vent feed gallery',surface(rows),material.bleed));}}
  // One pivoting vent per straight run of the cutout, turned together.
  const ventPivots=vents.map((v,i)=>{
    const dx=v.to-v.from,dz=ventAxisZ(v.to)-ventAxisZ(v.from),length=Math.hypot(dx,dz),mount=new THREE.Group(),pivot=new THREE.Group();
    mount.name=`${i?'Outer':'Inner'} vent axis`;mount.position.set(v.from,0,ventAxisZ(v.from));mount.rotation.y=-Math.atan2(dz,dx);wing.add(mount);
    pivot.name=`${i?'Outer':'Inner'} pivoting vent`;mount.add(pivot);
    const radiusAt=x=>ventRadius(v.from+dx*x/length);
    mesh(pivot,`${i?'Outer':'Inner'} vent tube`,ventTube(length,radiusAt),material.vent);
    // Ribs across the nozzle tie its two lips together.
    const n=Math.round(length/.16);
    for(let k=1;k<n;k++){const x=k/n*length,r=radiusAt(x);box(pivot,'Vent nozzle rib',[.0025,r*.62,.0032],[x,0,r*.9],material.titanium);}
    for(const x of [0,length])cylinder(pivot,'Vent end bearing',radiusAt(x)*.99,.008,[x+(x?.004:-.004),0,0],'x',material.titanium,32);
    return pivot;});
  mesh(wing,'Vent coupling',new THREE.SphereGeometry(ventRadius(8.5)*.72,20,14),material.titanium).position.set(8.5,0,ventAxisZ(8.5));
  cylinder(wing,'Vent pivot actuator',.0095,.15,[6.045,camber(6.04,.86),ventAxisZ(6.165)],'x',material.arm,24);
  const exhaust=createExhaust();wing.add(exhaust);
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(blade.geometry,28),new THREE.LineBasicMaterial({color:0x162227,transparent:true,opacity:.6}));
  outline.name='Blade silhouette edges';wing.add(outline);
  // The fine outer rail is a separate solid, leaving a real opening to the background.
  const railStations=[6.14,7.4,8.5,9.5,9.965];
  const trailingRail=mesh(wing,'Outer trailing-edge rail',loft(railStations,x=>{const t=bladeStation(x).fullTrailing;return[t-.012,t];},()=>.006,10),material.edge);
  const bladePlanformM2=projectedShellArea(blade.geometry),railPlanformM2=projectedShellArea(trailingRail.geometry);
  let outerPlanformM2=0;
  for(let i=1;i<stations.length;i++){
    const a=bladeStation(stations[i-1]),b=bladeStation(stations[i]);
    outerPlanformM2+=(stations[i]-stations[i-1])*((a.fullTrailing-a.leading)+(b.fullTrailing-b.leading))/2;
  }
  const area=Object.freeze({planformM2:bladePlanformM2+railPlanformM2,bladePlanformM2,railPlanformM2,
    outerPlanformM2,slotM2:outerPlanformM2-bladePlanformM2-railPlanformM2});
  line(wing,'Leading-edge wear strip',stations.filter((x,i)=>i%5===0||i===stations.length-1).map(x=>[x,0,bladeStation(x).leading]),0x192326,.0019);
  // Subtle inset panel seams, not painted arbitrary stripes.
  for(const x of [2.04,3.23,4.63,6.03,7.43,8.5]){
    const s=bladeStation(x),chord=s.trailing-s.leading;
    const points=[];for(let j=1;j<32;j++){const t=j/32;
      points.push([x,bladeOffset(x)+bladeHalf(x,t)+.008*chord*Math.sin(Math.PI*t)+.0009,s.leading+chord*t]);}
    line(wing,'Transverse panel joint',points,0x192326,.00125);
  }
  for(const x of [2.04,3.23,4.63,6.03,7.43,8.5]){
    const s=bladeStation(x); for(const z of [s.leading+.024,s.trailing-.02]) {
      const t=(z-s.leading)/(s.trailing-s.leading);
      cylinder(wing,'Flush panel rivet',.0026,.001,[x,bladeOffset(x)+bladeHalf(x,t)+.001,z],'y',material.arm,10);
    }
  }

  const edgeMaterial=new THREE.LineBasicMaterial({color:0x57675d,transparent:true,opacity:.24});
  for(const part of parts){if(part.isInstancedMesh)continue;const e=new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry,32),edgeMaterial);e.name='Inspection edges';e.visible=false;part.add(e);edgeObjects.push(e);}
  const clay = new THREE.MeshStandardMaterial({color:0xc4c9c2,metalness:.12,roughness:.65});
  const xray = new THREE.MeshStandardMaterial({color:0x8ab8ad,metalness:.18,roughness:.4,transparent:true,opacity:.24,depthWrite:false,side:THREE.DoubleSide});
  // X-ray keeps the bleed path solid: warm where air can flow, grey where the joint has shut it off.
  const hotBleed=new THREE.MeshStandardMaterial({color:0xe0702f,metalness:.2,roughness:.5,side:THREE.DoubleSide}),shutBleed=new THREE.MeshStandardMaterial({color:0x8d979b,metalness:.2,roughness:.6,side:THREE.DoubleSide});
  const downstream=new Set([...bleedParts.slice(1),...parts.filter(part=>/vent tube/.test(part.name))]),bleedSet=new Set([...bleedParts,...downstream]);
  let mode='material',opening=1,ventDeg=0;
  function paintBleed(){for(const part of bleedSet)part.material=mode!=='xray'?(mode==='clay'?clay:part.userData.originalMaterial):opening>.01||!downstream.has(part)?hotBleed:shutBleed;}
  function setVent(degrees){ventDeg=THREE.MathUtils.clamp(degrees,-ventLimitDeg,ventLimitDeg);for(const pivot of ventPivots)pivot.rotation.x=-THREE.MathUtils.degToRad(ventDeg);}
  function updateExhaust(seconds=0){exhaust.userData.update(THREE.MathUtils.degToRad(ventDeg),opening,seconds);}
  function setExhaust(show){exhaust.userData.shown=show;updateExhaust();}
  function setMaterial(next){mode=next;for(const part of parts){part.material=mode==='clay'?clay:mode==='xray'?xray:part.userData.originalMaterial;part.castShadow=mode!=='xray';}outline.visible=mode!=='xray';paintBleed();}
  function setPose(fold,explode=0){opening=bleedOpening(fold);paintBleed();updateExhaust();foldPivot.rotation.y=-THREE.MathUtils.degToRad(fold);
    for(const {part,base,direction}of explodeParts)part.position.copy(base).addScaledVector(direction,explode);group.updateMatrixWorld(true);}
  // Turns the whole assembly about the ball's centre, outboard end down.
  function setBall(degrees){const a=THREE.MathUtils.degToRad(degrees);group.rotation.z=-a;group.position.set(pinReach*(Math.cos(a)-1),-pinReach*Math.sin(a),0);group.updateMatrixWorld(true);}
  function setEdges(show){for(const edge of edgeObjects)edge.visible=show;}
  const anchors={ball:{parent:ball,point:new THREE.Vector3(ballX(-.05),.26,.299)},socket:{parent:socket,point:new THREE.Vector3(ballX(.3),.19,.2)},pin:{parent:pin,point:new THREE.Vector3(0,.14,0)},
    arm:{parent:wing,point:new THREE.Vector3(1.02,.055,.03)},slot:{parent:wing,point:new THREE.Vector3(9.05,.005,bladeStation(9.05).fullTrailing-.028)},
    vent:{parent:wing,point:new THREE.Vector3(8.9,.006,ventAxisZ(8.9))},innerVent:{parent:wing,point:new THREE.Vector3(8.2,.006,ventAxisZ(8.2))},
    valve:{parent:pin,point:new THREE.Vector3(0,0,.058)},tip:{parent:wing,point:new THREE.Vector3(9.99,.006,.04)},blade:{parent:wing,point:new THREE.Vector3(4.5,.015,.05)}};
  setPose(0);return{group,foldPivot,wing,parts,ventPivots,exhaust,setVent,setExhaust,updateExhaust,get bleed(){return opening;},get vent(){return ventDeg;},anchors,setPose,setBall,setMaterial,setEdges,dimensions,area};
}
