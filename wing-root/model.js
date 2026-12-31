import * as THREE from './vendor/three.module.js';
import { airfoil, bladeOffset, bladeStation, bladeThickness, layup } from './structure.js';
export { bladeStation };

// Metres, Y up, X spanwise, +Z aft. This file has no simulation dependencies.
export const dimensions = Object.freeze({ span: 10, chord: 0.4, tipChord: 0.2,
  featherAxisX: 0.32, socketDiameter: 0.8, pinDiameter: 0.064,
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
function loft(stations, bounds, thickness, chordSteps = 32, section = slimSection, offset = () => 0) {
  const positions = [], uvs = [], indices = [], ring = chordSteps * 2;
  stations.forEach((x, i) => {
    const [leading, trailing] = bounds(x), chord = trailing - leading;
    for (let j = 0; j < ring; j++) {
      const side = j < chordSteps ? 1 : -1;
      const t = j < chordSteps ? j / (chordSteps - 1) : 1 - (j - chordSteps) / (chordSteps - 1);
      const u = (1 - Math.cos(Math.PI * t)) / 2;
      // Closed trailing edge; modest carbon shell camber and a sharp perimeter.
      const profile = section(u);
      const half = Math.max(0.0007, thickness(x) * profile);
      positions.push(x, offset(x) + 0.008 * chord * Math.sin(Math.PI * u) + side * half, leading + u * chord);
      uvs.push(x * 2.8, u * chord * 2.8);
      if (i < stations.length - 1) {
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
  const sections = [-.53,-.48,-.4,-.3,-.2,-.1,0,.07];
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
    panel: new THREE.MeshStandardMaterial({ color: 0x303b41, metalness: 0.55, roughness: 0.4 })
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

  // The broad backing flange and hollow flared socket are separate from the clevis.
  const socket = new THREE.Group(); socket.name = 'Flared root socket'; group.add(socket);
  const profile = [[0.325,-1.075],[0.365,-1.035],[0.4,-.89],[0.397,-.77],[0.363,-.63],
    [0.302,-.48],[0.224,-.31],[0.198,-.25],[0.181,-.25],[0.207,-.31],[0.285,-.48],
    [0.345,-.63],[0.379,-.77],[0.382,-.89],[0.347,-1.025],[0.325,-1.057],[0.325,-1.075]];
  const bell = new THREE.LatheGeometry(profile.map(([r,x])=>new THREE.Vector2(r,x)),128);bell.rotateZ(-Math.PI/2);
  mesh(socket,'Hollow machined socket shell',bell,material.shell);
  ring(socket,'Rear mounting flange',.405,.29,.045,[-1.035,0,0],'x',material.edge);
  ring(socket,'Socket mouth lip',.199,.18,.018,[-.253,0,0],'x',material.titanium);
  ring(socket,'Rear seal',.377,.36,.014,[-1.013,0,0],'x',material.rubber);
  cylinder(socket,'Inboard attachment hub',.29,.105,[-1.08,0,0],'x',material.arm,64);
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;bolt(socket,[-1.14,.335*Math.cos(a),.335*Math.sin(a)],'x',.012);}
  // The long rounded recesses seen on each face of the reference shroud.
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2+Math.PI/4, a0=new THREE.Vector3(-.81,.395*Math.cos(a),.395*Math.sin(a));
    const a1=new THREE.Vector3(-.39,.255*Math.cos(a),.255*Math.sin(a));
    const center=a0.clone().add(a1).multiplyScalar(.5), direction=a1.clone().sub(a0);
    const slot=mesh(socket,'Axial socket ventilation recess',new THREE.CapsuleGeometry(.007,direction.length()-.014,4,8),material.recess);
    slot.position.copy(center);slot.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
    const rail=slot.clone();rail.geometry=slot.geometry.clone();rail.material=material.titanium;
    rail.scale.set(1.3,1.01,1.3);rail.position.addScaledVector(new THREE.Vector3(0,Math.cos(a),Math.sin(a)),-.0025);
    rail.userData.originalMaterial=material.titanium;socket.add(rail);parts.push(rail);
  }
  exploded(socket,[-.62,0,0]);
  const fixed = new THREE.Group(); fixed.name='Fixed root clevis';group.add(fixed);
  cylinder(fixed,'Drive trunnion',.112,.52,[-.53,0,0],'x',material.arm,64);
  ring(fixed,'Trunnion retaining ring',.12,.107,.025,[-.38,0,0],'x',material.bronze);
  const cheek=[[-.42,-.102],[-.12,-.125],[.045,-.125],[.133,-.073],[.15,0],[.133,.073],[.045,.125],[-.42,.102]];
  const relief=capsuleHole(-.32,-.13,0,.025);
  mesh(fixed,'Upper clevis cheek',plateGeometry(cheek,.037,.093,.008,[relief]),material.arm);
  mesh(fixed,'Lower clevis cheek',plateGeometry(cheek,.037,-.057,.008,[capsuleHole(-.32,-.13,0,.025)]),material.arm);
  for(const y of [-.098,.098]){ring(fixed,'Pin thrust washer',.051,.032,.009,[0,y,0],'y',material.bronze);}
  const pin = new THREE.Group();pin.name='Vertical folding pin';group.add(pin);
  cylinder(pin,'Solid hinge pin',.032,.252,[0,0,0],'y',material.titanium,64);
  cylinder(pin,'Upper pin cap',.043,.016,[0,.131,0],'y',material.arm,48);
  cylinder(pin,'Lower pin cap',.041,.014,[0,-.131,0],'y',material.arm,48);
  bolt(pin,[0,.142,0],'y',.017);exploded(pin,[0,.36,0]);
  for(const x of [-.34,-.20])for(const z of [-.068,.068])bolt(fixed,[x,.103,z],'y',.008);
  // The reference has curved covers above AND below the exposed clevis, rather
  // than bare cheek plates. They stay on the fixed root; the tongue folds in
  // the open band between them.
  const coverGeometry=clevisShroudGeometry();
  mesh(fixed,'Upper clevis shroud cover',coverGeometry,material.arm);
  const lowerCover=mesh(fixed,'Lower clevis shroud cover',coverGeometry.clone(),material.arm);
  lowerCover.scale.y=-1;
  const foldPivot = new THREE.Group();foldPivot.name='Fold axis — vertical pin';group.add(foldPivot);
  mesh(foldPivot,'Moving centre tongue',plateGeometry([[-.09,-.067],[.23,-.076],[.37,-.047],[.37,.047],[.23,.076],[-.09,.067]],.072,.036,.009),material.shell);
  ring(foldPivot,'Hinge bearing bronze sleeve',.045,.032,.07,[0,0,0],'y',material.bronze);
  const featherPivot = new THREE.Group();featherPivot.name='Blade feather axis';featherPivot.position.x=dimensions.featherAxisX;foldPivot.add(featherPivot);
  const wing = new THREE.Group();wing.name='Ten metre wing';wing.position.x=-dimensions.featherAxisX;featherPivot.add(wing);
  ring(foldPivot,'Feather bearing outer housing',.085,.066,.136,[.285,0,0],'x',material.arm);
  ring(wing,'Feather bearing rotating sleeve',.066,.045,.15,[.295,0,0],'x',material.titanium);
  ring(wing,'Bearing dust seal',.071,.062,.013,[.359,0,0],'x',material.rubber);
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2;bolt(foldPivot,[.36,.076*Math.cos(a),.076*Math.sin(a)],'x',.006);}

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
  for(let i=0;i<=120;i++){const x=1.06+i*(8.94/120);if(!stations.some(s=>Math.abs(x-s)<.0003))stations.push(x);}stations.sort((a,b)=>a-b);
  const blade=mesh(wing,'Carbon blade shell with open outer trailing edge',loft(stations,
    x=>{const s=bladeStation(x);return[s.leading,s.trailing];},bladeThickness,32,airfoil,bladeOffset),material.carbon);
  // Hidden load path: two tapered carbon caps joined by two shear webs.
  const spar=new THREE.Group();spar.name='Internal carbon spar';wing.add(spar);
  const under=(x,u)=>Math.max(.0004,bladeThickness(x)*airfoil(u)-layup.skin(x)),deep=(x,u)=>Math.max(.0002,under(x,u)-layup.cap(x));
  const sparStations=stations.filter(x=>x<=9.6),fraction=value=>()=>value;
  for(const side of [1,-1])mesh(spar,`${side>0?'Upper':'Lower'} spar cap`,sparMember(sparStations,fraction(layup.capFrom),fraction(layup.capTo),
    (x,u)=>side*(side>0?under:deep)(x,u),(x,u)=>side*(side>0?deep:under)(x,u)),material.edge);
  for(const [name,at] of [['Front',layup.capFrom],['Rear',layup.capTo]])mesh(spar,`${name} shear web`,sparMember(sparStations,
    chord=>at-layup.webThickness/2/chord,chord=>at+layup.webThickness/2/chord,x=>deep(x,at),x=>-deep(x,at),1),material.lower);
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
    const points=[];for(let j=1;j<32;j++){const t=j/32,p=airfoil(t);
      points.push([x,bladeOffset(x)+bladeThickness(x)*p+.008*chord*Math.sin(Math.PI*t)+.0009,s.leading+chord*t]);}
    line(wing,'Transverse panel joint',points,0x192326,.00125);
  }
  for(const x of [2.04,3.23,4.63,6.03,7.43,8.5]){
    const s=bladeStation(x); for(const z of [s.leading+.024,s.trailing-.02]) {
      const t=(z-s.leading)/(s.trailing-s.leading),p=airfoil(t);
      cylinder(wing,'Flush panel rivet',.0026,.001,[x,bladeOffset(x)+bladeThickness(x)*p+.001,z],'y',material.arm,10);
    }
  }

  const edgeMaterial=new THREE.LineBasicMaterial({color:0x57675d,transparent:true,opacity:.24});
  for(const part of parts){if(part.isInstancedMesh)continue;const e=new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry,32),edgeMaterial);e.name='Inspection edges';e.visible=false;part.add(e);edgeObjects.push(e);}
  const clay = new THREE.MeshStandardMaterial({color:0xc4c9c2,metalness:.12,roughness:.65});
  const xray = new THREE.MeshStandardMaterial({color:0x8ab8ad,metalness:.18,roughness:.4,transparent:true,opacity:.24,depthWrite:false,side:THREE.DoubleSide});
  function setMaterial(mode){for(const part of parts){part.material=mode==='clay'?clay:mode==='xray'?xray:part.userData.originalMaterial;part.castShadow=mode!=='xray';}outline.visible=mode!=='xray';}
  function setPose(fold,feather,explode=0){foldPivot.rotation.y=-THREE.MathUtils.degToRad(fold);featherPivot.rotation.x=-THREE.MathUtils.degToRad(feather);
    for(const {part,base,direction}of explodeParts)part.position.copy(base).addScaledVector(direction,explode);group.updateMatrixWorld(true);}
  function setEdges(show){for(const edge of edgeObjects)edge.visible=show;}
  const anchors={socket:{parent:socket,point:new THREE.Vector3(-.64,.25,.22)},pin:{parent:pin,point:new THREE.Vector3(0,.14,0)},
    arm:{parent:wing,point:new THREE.Vector3(1.02,.055,.03)},slot:{parent:wing,point:new THREE.Vector3(9.05,.005,bladeStation(9.05).fullTrailing-.028)},
    tip:{parent:wing,point:new THREE.Vector3(9.99,.006,.04)},blade:{parent:wing,point:new THREE.Vector3(4.5,.015,.05)}};
  setPose(0,0);return{group,foldPivot,featherPivot,wing,parts,anchors,setPose,setMaterial,setEdges,dimensions,area};
}
