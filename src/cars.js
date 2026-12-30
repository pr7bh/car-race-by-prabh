import * as THREE from 'three';
import { getCarTemplate } from './assets.js';
import { mergeMeshes } from './batching.js';
import { createDriver } from './driver.js';
import { createBulb, createCover, createHeadlights, createLampState, createPhotoLens, createTailLens, LAMPS } from './lamps.js';
import { createNitro } from './nitro.js';
import { createWheels, ROAD_HEIGHT, WHEELS } from './wheels.js';
import {
  createCarbonTexture,
  createContactShadowTexture,
  createPlateTexture,
  createUnderglowTexture,
} from './textures.js';

let sharedShadowTex = null;
let sharedCarbonTex = null;
let sharedUnderglowTex = null;

export const CAR_SPECS = [
  {
    id: 'viper',
    name: 'GT-R Viper',
    role: 'BALANCED',
    color: 0xd91f26,
    stripe: 0xffffff,
    accent: 0xff3b30,
    topSpeed: 74,
    accel: 34,
    grip: 9.2,
    driftGrip: 3.1,
    handling: 2.35,
    boostPower: 25,
    stats: { spd: 86, acc: 84, grp: 86 },
  },
  {
    id: 'apex911',
    name: 'Apex 911',
    role: 'DRIFT SPEC',
    color: 0x0968f5,
    stripe: 0x00f0ff,
    accent: 0x00d4ff,
    topSpeed: 71,
    accel: 36,
    grip: 10.1,
    driftGrip: 2.7,
    handling: 2.65,
    boostPower: 28,
    stats: { spd: 80, acc: 92, grp: 96 },
  },
  {
    id: 'valkyrie',
    name: 'Valkyrie V8',
    role: 'TOP SPEED',
    color: 0xf2a100,
    stripe: 0x151820,
    accent: 0xffc400,
    topSpeed: 79,
    accel: 32,
    grip: 8.6,
    driftGrip: 3.3,
    handling: 2.2,
    boostPower: 29,
    stats: { spd: 96, acc: 82, grp: 78 },
  },
];

export const AI_COLORS = [
  { name: 'NOVA', color: 0x10b972, stripe: 0xffffff },
  { name: 'KAI', color: 0x7a2ff0, stripe: 0x00e5ff },
  { name: 'REX', color: 0xf56217, stripe: 0x11151d },
];

// Sculpt a realistic fastback GT coupe side profile in (z, y) space, extruded across X
function buildSculptedBodyGeometry() {
  const s = new THREE.Shape();
  // Start at lower rear bumper (-Z is rear, +Z is front)
  s.moveTo(-2.22, 0.34);
  // Flat aerodynamic underbody to front splitter
  s.lineTo(2.18, 0.30);
  // Curved front bumper nose
  s.quadraticCurveTo(2.36, 0.34, 2.34, 0.50);
  s.quadraticCurveTo(2.30, 0.66, 2.02, 0.72);
  // Low sloping hood sweeping up to windshield base
  s.bezierCurveTo(1.56, 0.80, 1.18, 0.84, 0.90, 0.88);
  // Fastback roof sweep (lowered so separate glass cabin sits cleanly on top)
  s.bezierCurveTo(0.45, 0.92, -0.55, 0.94, -1.15, 0.92);
  // Muscular rear haunch & deck
  s.bezierCurveTo(-1.62, 0.90, -1.96, 0.88, -2.18, 0.80);
  // Crisp Kammback vertical tail
  s.lineTo(-2.25, 0.42);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 16,
  });
  // Center extrusion on X and rotate so shape X -> +Z (forward)
  geo.translate(0, 0, -0.86);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Smooth curved fastback cockpit canopy extruded across X
function buildGlassCanopyGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-1.38, 0.85);
  s.lineTo(0.95, 0.84);
  // Raked windshield
  s.bezierCurveTo(0.68, 1.16, 0.42, 1.32, 0.10, 1.35);
  // Smooth arched roofline
  s.bezierCurveTo(-0.32, 1.38, -0.78, 1.31, -1.16, 1.06);
  s.quadraticCurveTo(-1.30, 0.96, -1.38, 0.85);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.28,
    bevelEnabled: true,
    bevelThickness: 0.13,
    bevelSize: 0.04,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.64);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Placeholder materials marking which merged part receives which per-car material
const SLOTS = {};
for (const name of ['paint', 'glass', 'cover', 'tail', 'photo', 'head', 'day', 'details']) {
  SLOTS[name] = new THREE.MeshStandardMaterial({ name });
}
SLOTS.photo.userData.textured = true;
const prototypeCache = new Map();

// Takes a mesh apart: `slotAt(x, y, z)` names the material slot of every triangle, by its place on the car.
// null keeps the material of the mesh, 'none' drops the triangle.
function takeApart(mesh, slotAt) {
  const { index, attributes } = mesh.geometry;
  const { position } = attributes;
  const count = index ? index.count : position.count;
  const at = (i) => (index ? index.getX(i) : i);
  const middle = new THREE.Vector3();
  const corner = new THREE.Vector3();
  const pieces = new Map();
  for (let i = 0; i < count; i += 3) {
    middle.set(0, 0, 0);
    for (let k = 0; k < 3; k++) middle.add(corner.fromBufferAttribute(position, at(i + k)));
    middle.divideScalar(3).applyMatrix4(mesh.matrixWorld);
    const slot = slotAt(middle.x, middle.y, middle.z);
    if (!pieces.has(slot)) pieces.set(slot, { map: new Map(), index: [] });
    const { map, index: list } = pieces.get(slot);
    for (let k = 0; k < 3; k++) {
      const v = at(i + k);
      if (!map.has(v)) map.set(v, map.size);
      list.push(map.get(v));
    }
  }
  pieces.delete('none');
  return [...pieces].map(([slot, { map, index: list }]) => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(attributes)) {
      const { itemSize } = attribute;
      const array = new Float32Array(map.size * itemSize);
      for (const [from, to] of map) for (let c = 0; c < itemSize; c++) array[to * itemSize + c] = attribute.getComponent(from, c);
      geometry.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
    }
    geometry.setIndex(list);
    const piece = new THREE.Mesh(geometry, slot ? SLOTS[slot] : mesh.material);
    piece.matrixWorld.copy(mesh.matrixWorld);
    return piece;
  });
}

// Merge a GLB's dozens of meshes by material, once per model. Every car of that model then shares
// the merged geometry. `slotFor(mesh)` names the per-car material slot (null keeps its own), or gives a
// function that does so for every part of the mesh. `yaw` turns the front of the car to +z.
function getCarPrototype(carId, template, slotFor, yaw = 0) {
  if (prototypeCache.has(carId)) return prototypeCache.get(carId);
  const model = template.clone(true);
  model.rotation.y = yaw;
  const car = new THREE.Group().add(model);
  car.updateMatrixWorld(true);

  const collect = (root, skip = []) => {
    const meshes = [];
    const visit = (obj) => {
      if (skip.includes(obj)) return;
      if (obj.isMesh) {
        const slot = slotFor(obj);
        obj.material.forceSinglePass = true; // otherwise see-through parts look up their shader anew every frame
        if (typeof slot === 'function') {
          meshes.push(...takeApart(obj, slot));
          return;
        }
        if (slot) {
          obj.material = SLOTS[slot];
        } else if (obj.material.transmission > 0) {
          // Transmission makes three.js render the whole scene a second time: use plain blending
          obj.material.transmission = 0;
          obj.material.transparent = true;
          obj.material.opacity = 0.3;
          obj.material.depthWrite = false;
        }
        meshes.push(obj);
      }
      obj.children.forEach(visit);
    };
    visit(root);
    return meshes;
  };

  const wheelNodes = WHEELS[carId].nodes.map((name) => car.getObjectByName(name));
  const prototype = {
    parts: mergeMeshes(collect(car, wheelNodes), car),
    wheelParts: mergeMeshes(wheelNodes.flatMap((node) => collect(node)), car),
  };
  prototypeCache.set(carId, prototype);
  return prototype;
}

// Adds a model to the leaning `body`, and its wheels to `root`, so that they stay on the road.
// `materials` are the ones of this car for the slots. Returns the wheels.
function addModel(root, body, carId, { parts, wheelParts }, materials, { scale, position }) {
  for (const slot in materials) materials[slot].name = slot;
  const own = ({ material }) => (SLOTS[material.name] === material ? materials[material.name] : material);
  const wheels = createWheels(carId, wheelParts, own);
  for (const [parent, meshes] of [[body, parts.map((part) => new THREE.Mesh(part.geometry, own(part)))], [root, wheels.meshes]]) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    group.position.copy(position);
    group.add(...meshes);
    parent.add(group);
  }
  return wheels;
}

let cachedBodyGeo = null;
let cachedCanopyGeo = null;

// The detailed car models are too heavy to draw into the shadow map every frame, so an invisible
// low-poly GT body of the same size casts the sun shadow for them
let casterGeo = null;
const casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function addShadowCaster(body) {
  if (!casterGeo) {
    const model = new THREE.Group();
    model.add(new THREE.Mesh(buildSculptedBodyGeometry(), casterMat), new THREE.Mesh(buildGlassCanopyGeometry(), casterMat));
    casterGeo = mergeMeshes(model.children, model)[0].geometry;
  }
  const caster = new THREE.Mesh(casterGeo, casterMat);
  caster.castShadow = true;
  body.add(caster);
}

const VIPER_SCALE = 1.06;

// Puts somebody at the wheel, once their model is loaded. Returns whether that happened just now.
function withDriver(car, wheels, colorHex) {
  let driver = null;
  car.seatDriver = () => {
    if (driver) return false;
    driver = createDriver(car.modelId, colorHex);
    if (driver) car.body.add(driver.mesh);
    return !!driver;
  };
  car.turnWheels = (rolled, steer) => {
    wheels.turn(rolled, steer);
    driver?.look(steer);
  };
  return car;
}

// They stay level, however the body leans
function addHeadlights(root, carId) {
  const light = createHeadlights(carId);
  root.add(light, light.target);
}

export function createFerrariCarMesh(template, colorHex, stripeHex, { addHeadlightBeam = false, underglow = false, isPlayer = false, sunShadow = false } = {}) {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedUnderglowTex) sharedUnderglowTex = createUnderglowTexture();

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  if (sunShadow) addShadowCaster(body);

  // Soft realistic oval contact shadow (raised cleanly above asphalt y=0.04 to stop Z-fighting!)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.95, 5.5),
    new THREE.MeshBasicMaterial({ map: sharedShadowTex, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  shadow.renderOrder = 1;
  root.add(shadow);

  // Optional soft feathered night underglow (no hard rectangular edge!)
  let glow = null;
  if (underglow) {
    glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.65, 5.2),
      new THREE.MeshBasicMaterial({
        map: sharedUnderglowTex,
        color: stripeHex === 0x151820 ? colorHex : stripeHex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.11;
    glow.renderOrder = 2;
    root.add(glow);
  }

  // Photorealistic clearcoat automotive materials
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.88,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.65,
  });
  const detailsMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.92,
    roughness: 0.28,
    envMapIntensity: 1.4,
  });
  // Ultra-glossy automotive tinted glass (NO transmission double-render pass -> 2x smoother FPS!)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091321,
    metalness: 0.9,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.75,
  });
  const lampState = createLampState();

  const prototype = getCarPrototype('viper', template, (mesh) => {
    const nm = (mesh.name || '').toLowerCase();
    if (nm === 'body') return 'paint';
    // Clear covers over the headlights, and nothing over the tail lamps, which have glass of their own
    if (nm === 'glass') return (x, y, z) => (z < -1.9 ? 'none' : z > 1.3 ? 'cover' : 'glass');
    if (nm === 'lights_red') return (x, y, z) => (z < -1.7 && y > 0.75 ? 'tail' : null);
    if (nm === 'brakes') return 'tail';
    if (nm === 'lights') return 'head';
    if (nm === 'leds') return (x, y, z) => (z > 1.3 ? 'day' : null);
    if (nm.startsWith('rim_') || nm === 'trim') return 'details';
    // Grille, lip, sills and seats are black, not grey
    const black = { Interior_light: 0.02, Interior_dark: 0.02, plastic_gray: 0.03, Leather: 0.035 }[mesh.material.name];
    if (black) mesh.material.color.setScalar(black);
    return null;
  }, Math.PI); // the only model that faces -z
  const fit = { scale: VIPER_SCALE, position: new THREE.Vector3() };
  const materials = {
    paint: bodyMat,
    glass: glassMat,
    cover: createCover(),
    tail: createTailLens('viper', lampState, fit),
    head: createBulb(lampState, 0.55, 14),
    day: createBulb(lampState, 3.2, 5),
    details: detailsMat,
  };

  const wheels = addModel(root, body, 'viper', prototype, materials, fit);

  // Number plate in the recess above the exhausts
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.112).rotateY(Math.PI).rotateX(0.345),
    new THREE.MeshStandardMaterial({ name: 'license', map: createPlateTexture(isPlayer ? 'APEX GT' : `VPR ${1000 + (colorHex % 9000)}`), roughness: 0.42 })
  );
  plate.position.set(0, 0.685 - ROAD_HEIGHT, -2.358);
  body.add(plate);

  if (addHeadlightBeam && isPlayer) addHeadlights(root, 'viper');

  // From the middle exhaust
  const burn = createNitro(body, root, { aside: 0.18, height: 0.34, back: 2.42 });

  return withDriver({
    root,
    body,
    lamps: LAMPS.viper,
    lampState,
    burn,
    underglow: glow?.material,
    wheelRadius: WHEELS.viper.front[2] * VIPER_SCALE,
    spokes: WHEELS.viper.spokes,
    isFerrari: true,
    modelId: 'viper',
  }, wheels, colorHex);
}

export function createPorscheOrConceptMesh(template, colorHex, stripeHex, carId, { addHeadlightBeam = false, underglow = false, isPlayer = false, sunShadow = false } = {}) {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedUnderglowTex) sharedUnderglowTex = createUnderglowTexture();

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  if (sunShadow) addShadowCaster(body);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.95, 5.5),
    new THREE.MeshBasicMaterial({ map: sharedShadowTex, transparent: true, opacity: 0.82, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  root.add(shadow);

  let glow = null;
  if (underglow) {
    glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.65, 5.2),
      new THREE.MeshBasicMaterial({
        map: sharedUnderglowTex,
        color: stripeHex === 0x151820 ? colorHex : stripeHex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.06;
    root.add(glow);
  }

  const prototype = getCarPrototype(carId, template, (mesh) => {
    const nm = (mesh.name || '').toLowerCase();
    const matName = (mesh.material?.name || '').toLowerCase();
    if (carId === 'apex911') {
      if (matName === 'paint' || matName === 'coat') return 'paint';
      if (matName === 'window') return 'glass';
      if (matName === 'glass') return 'cover'; // over the headlights
      if (matName === 'tex_shiny') return 'photo';
      if (matName === 'lights') return nm === 'bumper_front001_2' ? 'day' : 'head';
    } else if (carId === 'valkyrie') {
      if (matName.startsWith('paint 1')) return 'paint';
      if (nm.includes('windshield')) return 'glass';
      if (nm === 'bodytaillights') return 'tail';
      if (nm === 'bodyheadlights') return 'head';
      if (matName === 'signallight') mesh.material.emissiveIntensity = 0.04; // they only blink before a turn
    }
    return null;
  });

  // Normalize to a real 4.68 m length, centered, with the tires on the ground
  if (!prototype.fit) {
    const box = new THREE.Box3();
    [...prototype.parts, ...prototype.wheelParts].forEach(({ geometry }) => box.union(geometry.boundingBox));
    const scale = 4.68 / Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.01);
    prototype.fit = {
      scale,
      position: new THREE.Vector3(
        -(box.min.x + box.max.x) * 0.5 * scale,
        -box.min.y * scale,
        -(box.min.z + box.max.z) * 0.5 * scale
      ),
      wheelRadius: (WHEELS[carId].front[2] - box.min.y) * scale,
    };
  }

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.86,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.65,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091321,
    metalness: 0.9,
    roughness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.86,
    envMapIntensity: 1.75,
  });
  const lampState = createLampState();
  let photo = null;
  if (carId === 'apex911') template.traverse((o) => { if (o.material?.name === 'tex_shiny') photo = o.material; });
  const materials = {
    paint: paintMat,
    glass: glassMat,
    cover: createCover(),
    ...(photo ? { photo: createPhotoLens(photo, lampState) } : { tail: createTailLens(carId, lampState, prototype.fit) }),
    head: createBulb(lampState, carId === 'valkyrie' ? 3 : 0.7, carId === 'valkyrie' ? 9 : 14),
    day: createBulb(lampState, 3, 4),
  };
  const wheels = addModel(root, body, carId, prototype, materials, prototype.fit);

  if (addHeadlightBeam && isPlayer) addHeadlights(root, carId);

  const burn = createNitro(body, root, { aside: 0.32, height: 0.34, back: 2.38 });

  return withDriver({
    root,
    body,
    lamps: LAMPS[carId],
    lampState,
    burn,
    underglow: glow?.material,
    wheelRadius: prototype.fit.wheelRadius,
    spokes: WHEELS[carId].spokes,
    isFerrari: true,
    modelId: carId,
  }, wheels, colorHex);
}

export function createCarMesh(colorHex, stripeHex, opts = {}) {
  const carId = opts.carId || 'viper';
  const tpl = getCarTemplate(carId);
  if (tpl) {
    if (carId === 'apex911' || carId === 'valkyrie') {
      return createPorscheOrConceptMesh(tpl, colorHex, stripeHex, carId, opts);
    }
    return createFerrariCarMesh(tpl, colorHex, stripeHex, opts);
  }
  const { addHeadlightBeam = false, underglow = false, isPlayer = false } = opts;
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedUnderglowTex) sharedUnderglowTex = createUnderglowTexture();
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonTexture();
  if (!cachedBodyGeo) cachedBodyGeo = buildSculptedBodyGeometry();
  if (!cachedCanopyGeo) cachedCanopyGeo = buildGlassCanopyGeometry();

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Liquid metallic automotive clearcoat paint
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.78,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    envMapIntensity: 1.45,
  });
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: stripeHex,
    metalness: 0.4,
    roughness: 0.2,
    clearcoat: 0.9,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: sharedCarbonTex,
    metalness: 0.35,
    roughness: 0.38,
    clearcoat: 0.75,
    clearcoatRoughness: 0.22,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x06101f,
    metalness: 0.95,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
  });

  // Soft realistic oval contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.95, 5.6),
    new THREE.MeshBasicMaterial({ map: sharedShadowTex, transparent: true, opacity: 0.78, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.095;
  shadow.renderOrder = 1;
  root.add(shadow);

  // Subtle underbody neon on night circuit
  let glow = null;
  if (underglow) {
    glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 4.15),
      new THREE.MeshBasicMaterial({
        color: stripeHex === 0x151820 ? colorHex : stripeHex,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.11;
    glow.renderOrder = 2;
    root.add(glow);
  }

  // Sculpted beveled GT body shell
  const hull = new THREE.Mesh(cachedBodyGeo, paintMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  body.add(hull);

  // Curved glass canopy greenhouse
  const canopy = new THREE.Mesh(cachedCanopyGeo, glassMat);
  canopy.castShadow = true;
  body.add(canopy);

  // Sleek painted roof cap sitting flush on the curved canopy
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.055, 0.92), paintMat);
  roofCap.position.set(0, 1.385, -0.18);
  roofCap.rotation.x = 0.04;
  body.add(roofCap);

  // Woven carbon roof aero scoop
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.48), carbonMat);
  scoop.position.set(0, 1.44, -0.26);
  body.add(scoop);

  // Wide flared fender arches (half-cylinders curving over top of each wheel along X axis)
  const archGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.24, 20, 1, false, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2);
  [
    [-0.98, 0.44, 1.36],
    [0.98, 0.44, 1.36],
    [-1.02, 0.46, -1.34],
    [1.02, 0.46, -1.34],
  ].forEach(([x, y, z]) => {
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(x, y, z);
    arch.scale.set(1, 0.92, 1.08);
    arch.castShadow = true;
    body.add(arch);
  });

  // Carbon side skirts & front splitter & rear diffuser
  const skirtL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 2.15), carbonMat);
  skirtL.position.set(-1.02, 0.27, 0.02);
  const skirtR = skirtL.clone();
  skirtR.position.x = 1.02;
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 0.48), carbonMat);
  splitter.position.set(0, 0.25, 2.24);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.16, 0.08), carbonMat);
  grille.position.set(0, 0.42, 2.34);
  body.add(skirtL, skirtR, splitter, grille);

  // Carbon side air-intake vents behind doors
  const ventGeo = new THREE.BoxGeometry(0.08, 0.24, 0.72);
  const vL = new THREE.Mesh(ventGeo, carbonMat);
  vL.position.set(-0.98, 0.64, -0.35);
  const vR = vL.clone();
  vR.position.x = 0.98;
  body.add(vL, vR);

  // Dual pinstripe racing livery down the hood & rear deck
  const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.018, 1.32), stripeMat);
  hStripe.position.set(-0.12, 0.805, 1.54);
  hStripe.rotation.x = 0.14;
  const hStripe2 = hStripe.clone();
  hStripe2.position.x = 0.12;
  const rStripe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.018, 0.84), stripeMat);
  rStripe.position.set(-0.12, 0.955, -1.62);
  const rStripe2 = rStripe.clone();
  rStripe2.position.x = 0.12;
  body.add(hStripe, hStripe2, rStripe, rStripe2);

  // Aerodynamic side mirrors on slim stalks
  const mirGeo = new THREE.BoxGeometry(0.26, 0.09, 0.16);
  const mL = new THREE.Mesh(mirGeo, carbonMat);
  mL.position.set(-0.98, 0.96, 0.56);
  const mR = mL.clone();
  mR.position.x = 0.98;
  body.add(mL, mR);

  // Swan-neck carbon fiber GT rear wing spoiler
  const pylonGeo = new THREE.BoxGeometry(0.075, 0.44, 0.28);
  const pL = new THREE.Mesh(pylonGeo, carbonMat);
  pL.position.set(-0.62, 1.12, -1.96);
  const pR = pL.clone();
  pR.position.x = 0.62;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.065, 0.44), carbonMat);
  wing.position.set(0, 1.36, -2.04);
  wing.rotation.x = 0.14;
  wing.castShadow = true;
  const wingEndL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.52), paintMat);
  wingEndL.position.set(-1.13, 1.36, -2.04);
  const wingEndR = wingEndL.clone();
  wingEndR.position.x = 1.13;
  body.add(pL, pR, wing, wingEndL, wingEndR);

  // Projector LED headlights (+Z front)
  const lampState = createLampState();
  const headMat = createBulb(lampState, 2.5, 9);
  const hGeo = new THREE.BoxGeometry(0.46, 0.09, 0.08);
  const hL = new THREE.Mesh(hGeo, headMat);
  hL.position.set(-0.68, 0.62, 2.31);
  const hR = hL.clone();
  hR.position.x = 0.68;
  body.add(hL, hR);

  if (addHeadlightBeam && isPlayer) addHeadlights(root, 'simple');

  // Signature full-width sculpted LED rear taillight bar
  const tailMat = createTailLens('simple', lampState, { scale: 1, position: new THREE.Vector3(0, 0.72, -2.31) });
  const lightbar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.085, 0.09), tailMat);
  lightbar.position.set(0, 0.72, -2.31);
  body.add(lightbar);

  // Dark rear license recess plate
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.18, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xf4f6f9 })
  );
  plate.position.set(0, 0.54, -2.33);
  body.add(plate);

  // Carbon rear diffuser + 4 aero fins + quad titanium exhaust tips
  const diff = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.22, 0.18), carbonMat);
  diff.position.set(0, 0.34, -2.28);
  body.add(diff);
  for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.26), carbonMat);
    fin.position.set(fx, 0.33, -2.31);
    body.add(fin);
  }
  const pipeGeo = new THREE.CylinderGeometry(0.072, 0.085, 0.28, 12);
  pipeGeo.rotateX(Math.PI / 2);
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e3, metalness: 0.96, roughness: 0.12 });
  for (const ex of [-0.52, -0.34, 0.34, 0.52]) {
    const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    pipe.position.set(ex, 0.36, -2.38);
    body.add(pipe);
  }

  const burn = createNitro(body, root, { aside: 0.43, height: 0.36, back: 2.44 });

  // Realistic Wheels (rubber tire + deep forged rim + 5 twin spokes + steel rotor + red Brembo caliper!)
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.86 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xdce2ec, metalness: 0.94, roughness: 0.14 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x767f8e, metalness: 0.88, roughness: 0.36 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xe62020, roughness: 0.32, metalness: 0.25 });

  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const rimRingGeo = new THREE.TorusGeometry(0.28, 0.036, 8, 20);
  rimRingGeo.rotateY(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.07, 16);
  rotorGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.055, 0.54, 0.06);
  const calGeo = new THREE.BoxGeometry(0.14, 0.22, 0.14);

  const wheelConfigs = [
    { x: -0.96, y: 0.42, z: 1.36, front: true, side: -1 },
    { x: 0.96, y: 0.42, z: 1.36, front: true, side: 1 },
    { x: -0.99, y: 0.44, z: -1.34, front: false, side: -1 },
    { x: 0.99, y: 0.44, z: -1.34, front: false, side: 1 },
  ];

  const wheels = [];
  const frontPivots = [];
  wheelConfigs.forEach((wc) => {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);

    // Non-spinning brake caliper
    const caliper = new THREE.Mesh(calGeo, caliperMat);
    caliper.position.set(wc.side * 0.06, 0.03, wc.front ? -0.17 : 0.17);
    pivot.add(caliper);

    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = wc.side * 0.04;
    const rimRing = new THREE.Mesh(rimRingGeo, rimMat);
    rimRing.position.x = wc.side * 0.15;
    spin.add(tire, rotor, rimRing);

    for (let k = 0; k < 5; k++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.position.x = wc.side * 0.16;
      sp.rotation.x = (k / 5) * Math.PI;
      spin.add(sp);
    }

    pivot.add(spin);
    root.add(pivot);
    wheels.push(spin);
    if (wc.front) frontPivots.push(pivot);
  });

  return {
    root,
    body,
    lamps: LAMPS.simple,
    lampState,
    burn,
    underglow: glow?.material,
    turnWheels(rolled, steer) {
      for (const wheel of wheels) wheel.rotation.x = rolled;
      for (const pivot of frontPivots) pivot.rotation.y = steer;
    },
    wheelRadius: 0.42,
    spokes: 10,
  };
}
