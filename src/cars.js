import * as THREE from 'three';
import { getCarTemplate } from './assets.js';
import { mergeMeshes } from './batching.js';
import {
  createCarbonTexture,
  createContactShadowTexture,
  createHeadlightConeTexture,
  createUnderglowTexture,
} from './textures.js';

let sharedShadowTex = null;
let sharedCarbonTex = null;
let sharedHeadlightTex = null;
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
for (const name of ['paint', 'glass', 'tail', 'head', 'details']) {
  SLOTS[name] = new THREE.MeshStandardMaterial({ name });
}
const prototypeCache = new Map();

// Merge a GLB's dozens of meshes by material, once per model. Every car of that model then shares
// the merged geometry. `slotFor(mesh)` names the per-car material slot (or null to keep its own).
function getCarPrototype(carId, template, slotFor, wheelNames = []) {
  if (prototypeCache.has(carId)) return prototypeCache.get(carId);
  const car = template.clone(true);
  car.updateMatrixWorld(true);

  const collect = (root, skip = []) => {
    const meshes = [];
    const visit = (obj) => {
      if (skip.includes(obj)) return;
      if (obj.isMesh) {
        const slot = slotFor(obj);
        if (slot) {
          obj.material = SLOTS[slot];
        } else if (obj.material.transmission > 0) {
          // Transmission makes three.js render the whole scene a second time: use plain blending
          obj.material.transmission = 0;
          obj.material.transparent = true;
          obj.material.opacity = 0.3;
          obj.material.depthWrite = false;
        }
        obj.material.forceSinglePass = true; // otherwise see-through parts look up their shader anew every frame
        meshes.push(obj);
      }
      obj.children.forEach(visit);
    };
    visit(root);
    return meshes;
  };

  const inverse = new THREE.Matrix4().copy(car.matrixWorld).invert();
  const wheelNodes = wheelNames.map((name) => car.getObjectByName(name)).filter(Boolean);
  const prototype = {
    parts: mergeMeshes(collect(car, wheelNodes), car),
    wheels: wheelNodes.map((node) => ({
      name: node.name,
      parentMatrix: new THREE.Matrix4().multiplyMatrices(inverse, node.parent.matrixWorld),
      position: node.position.clone(),
      quaternion: node.quaternion.clone(),
      scale: node.scale.clone(),
      parts: mergeMeshes(collect(node), node),
    })),
  };
  prototypeCache.set(carId, prototype);
  return prototype;
}

function addParts(target, parts, materials) {
  for (const { material, geometry } of parts) {
    const own = SLOTS[material.name] === material ? materials[material.name] : material;
    target.add(new THREE.Mesh(geometry, own));
  }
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

export function createFerrariCarMesh(template, colorHex, stripeHex, { addHeadlightBeam = false, underglow = false, isPlayer = false, sunShadow = false } = {}) {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedHeadlightTex) sharedHeadlightTex = createHeadlightConeTexture();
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
  shadow.position.y = 0.095;
  shadow.renderOrder = 1;
  root.add(shadow);

  // Optional soft feathered night underglow (no hard rectangular edge!)
  if (underglow) {
    const glow = new THREE.Mesh(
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
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x991010 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fcff });

  const prototype = getCarPrototype('viper', template, (mesh) => {
    const nm = (mesh.name || '').toLowerCase();
    if (nm === 'body') return 'paint';
    if (nm === 'glass') return 'glass';
    if (nm === 'lights_red') return 'tail';
    if (nm === 'lights') return 'head';
    if (nm.startsWith('rim_') || nm === 'trim') return 'details';
    // Grille, lip, sills and seats are black, not grey
    const black = { Interior_light: 0.02, Interior_dark: 0.02, plastic_gray: 0.03, Leather: 0.035 }[mesh.material.name];
    if (black) mesh.material.color.setScalar(black);
    return null;
  }, ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']);
  const materials = { paint: bodyMat, glass: glassMat, tail: tailMat, head: headMat, details: detailsMat };

  // Real Ferrari 458 Italia GLB, oriented front nose to +Z
  const car = new THREE.Group();
  car.rotation.y = Math.PI;
  car.scale.setScalar(1.06);
  addParts(car, prototype.parts, materials);
  body.add(car);

  // Front wheels sit inside steering pivots so steering doesn't fight wheel spin!
  const wheels = [];
  const frontPivots = [];
  prototype.wheels.forEach((proto) => {
    const mount = new THREE.Group();
    proto.parentMatrix.decompose(mount.position, mount.quaternion, mount.scale);
    const pivot = new THREE.Group();
    pivot.position.copy(proto.position);
    const wheel = new THREE.Group();
    wheel.quaternion.copy(proto.quaternion);
    wheel.scale.copy(proto.scale);
    addParts(wheel, proto.parts, materials);
    pivot.add(wheel);
    mount.add(pivot);
    car.add(mount);
    wheels.push(wheel);
    if (proto.name === 'wheel_fl' || proto.name === 'wheel_fr') frontPivots.push(pivot);
  });

  // Soft feathered dual-projector LED headlight ground projection (zero hard box!)
  if (addHeadlightBeam) {
    const beamGeo = new THREE.PlaneGeometry(8.5, 22);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.rotateY(Math.PI);
    const beamMat = new THREE.MeshBasicMaterial({
      map: sharedHeadlightTex,
      transparent: true,
      opacity: isPlayer ? 0.55 : 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 0.35, 13.0);
    beam.rotation.x = -0.016; // rises from 0.17 to 0.53, so the far end never dips into the road
    beam.renderOrder = 3;
    body.add(beam);

    if (isPlayer) {
      const spot = new THREE.SpotLight(0xf2f8ff, 65, 88, Math.PI / 4.6, 0.85, 1.25);
      spot.position.set(0, 0.85, 2.25);
      spot.target.position.set(0, 0.0, 30);
      body.add(spot, spot.target);
    }
  }

  // Dual-layer Nitro exhaust flames positioned at the Ferrari's rear center exhaust exit (-Z)
  const outerGeo = new THREE.ConeGeometry(0.18, 1.85, 10);
  outerGeo.rotateX(-Math.PI / 2);
  outerGeo.translate(0, 0, -0.92);
  const innerGeo = new THREE.ConeGeometry(0.095, 1.2, 8);
  innerGeo.rotateX(-Math.PI / 2);
  innerGeo.translate(0, 0, -0.6);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x00d8ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe8fdff,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const makeFlame = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 0.34, -2.42);
    g.add(new THREE.Mesh(outerGeo, flameMat));
    g.add(new THREE.Mesh(innerGeo, coreMat));
    g.visible = false;
    return g;
  };
  const flameL = makeFlame(-0.18);
  const flameR = makeFlame(0.18);
  body.add(flameL, flameR);

  return {
    root,
    body,
    tailMat,
    flameL,
    flameR,
    flameMat,
    wheels,
    frontPivots,
    isFerrari: true,
    modelId: 'viper',
  };
}

export function createPorscheOrConceptMesh(template, colorHex, stripeHex, carId, { addHeadlightBeam = false, underglow = false, isPlayer = false, sunShadow = false } = {}) {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedHeadlightTex) sharedHeadlightTex = createHeadlightConeTexture();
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

  if (underglow) {
    const glow = new THREE.Mesh(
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

  // Exact verified forward orientation per GLB (+Z = forward nose):
  // - ferrari.glb: rear lights at +Z -> needs rotation.y = Math.PI
  // - porsche911.glb: front bumper at +2.04 -> already +Z (rotation.y = 0)
  // - valkyrie.glb (CarConcept): headlights at +2.18 -> already +Z (rotation.y = 0)
  const prototype = getCarPrototype(carId, template, (mesh) => {
    const nm = (mesh.name || '').toLowerCase();
    const matName = (mesh.material?.name || '').toLowerCase();
    if (carId === 'apex911') {
      if (matName === 'paint' || matName === 'coat') return 'paint';
      if (matName === 'window' || matName === 'glass') return 'glass';
    } else if (carId === 'valkyrie') {
      if (matName.startsWith('paint 1')) return 'paint';
      if (nm.includes('windshield')) return 'glass';
      if (nm.includes('taillight')) return 'tail';
    }
    return null;
  });

  // Normalize to a real 4.68 m length, centered, with the tires on the ground
  if (!prototype.fit) {
    const box = new THREE.Box3();
    prototype.parts.forEach(({ geometry }) => box.union(geometry.boundingBox));
    const scale = 4.68 / Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 0.01);
    prototype.fit = {
      scale,
      position: new THREE.Vector3(
        -(box.min.x + box.max.x) * 0.5 * scale,
        -box.min.y * scale,
        -(box.min.z + box.max.z) * 0.5 * scale
      ),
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
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x991010 });

  const inner = new THREE.Group();
  inner.scale.setScalar(prototype.fit.scale);
  inner.position.copy(prototype.fit.position);
  addParts(inner, prototype.parts, { paint: paintMat, glass: glassMat, tail: tailMat });
  body.add(inner);

  // Subtle rear brake bar overlay for Porsche so braking flares clearly!
  if (carId === 'apex911') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.09, 0.08), tailMat);
    bar.position.set(0, 0.82, -2.26);
    body.add(bar);
  }

  if (addHeadlightBeam) {
    const beamGeo = new THREE.PlaneGeometry(8.5, 22);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.rotateY(Math.PI);
    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        map: sharedHeadlightTex,
        transparent: true,
        opacity: isPlayer ? 0.55 : 0.38,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.position.set(0, 0.35, 13.0);
    beam.rotation.x = -0.016; // rises from 0.17 to 0.53, so the far end never dips into the road
    beam.renderOrder = 3;
    body.add(beam);

    if (isPlayer) {
      const spot = new THREE.SpotLight(0xf2f8ff, 65, 88, Math.PI / 4.6, 0.85, 1.25);
      spot.position.set(0, 0.85, 2.25);
      spot.target.position.set(0, 0.0, 30);
      body.add(spot, spot.target);
    }
  }

  const outerGeo = new THREE.ConeGeometry(0.18, 1.85, 10);
  outerGeo.rotateX(-Math.PI / 2);
  outerGeo.translate(0, 0, -0.92);
  const innerGeo = new THREE.ConeGeometry(0.095, 1.2, 8);
  innerGeo.rotateX(-Math.PI / 2);
  innerGeo.translate(0, 0, -0.6);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x00d8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe8fdff, transparent: true, opacity: 0.98, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const makeFlame = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 0.34, -2.38);
    g.add(new THREE.Mesh(outerGeo, flameMat));
    g.add(new THREE.Mesh(innerGeo, coreMat));
    g.visible = false;
    return g;
  };
  const flameL = makeFlame(-0.32);
  const flameR = makeFlame(0.32);
  body.add(flameL, flameR);

  return {
    root,
    body,
    tailMat,
    flameL,
    flameR,
    flameMat,
    wheels: [],
    frontPivots: [],
    isFerrari: true,
    modelId: carId,
  };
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
  if (!sharedHeadlightTex) sharedHeadlightTex = createHeadlightConeTexture();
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
  if (underglow) {
    const glow = new THREE.Mesh(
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
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf7fbff });
  const hGeo = new THREE.BoxGeometry(0.46, 0.09, 0.08);
  const hL = new THREE.Mesh(hGeo, headMat);
  hL.position.set(-0.68, 0.62, 2.31);
  const hR = hL.clone();
  hR.position.x = 0.68;
  body.add(hL, hR);

  // Soft feathered dual-projector LED headlight ground projection (fallback GT car)
  if (addHeadlightBeam) {
    if (!sharedHeadlightTex) sharedHeadlightTex = createHeadlightConeTexture();
    const beamGeo = new THREE.PlaneGeometry(8.5, 22);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.rotateY(Math.PI);
    const beamMat = new THREE.MeshBasicMaterial({
      map: sharedHeadlightTex,
      transparent: true,
      opacity: isPlayer ? 0.55 : 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 0.35, 13.0);
    beam.rotation.x = -0.016; // rises from 0.17 to 0.53, so the far end never dips into the road
    beam.renderOrder = 3;
    body.add(beam);

    if (isPlayer) {
      const spot = new THREE.SpotLight(0xf2f8ff, 65, 88, Math.PI / 4.6, 0.85, 1.25);
      spot.position.set(0, 0.9, 2.2);
      spot.target.position.set(0, 0.0, 28);
      body.add(spot, spot.target);
    }
  }

  // Signature full-width sculpted LED rear taillight bar
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x8a0d0d });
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

  // Dual-layer Nitro exhaust flames (outer cyan aura + hot white core)
  const outerGeo = new THREE.ConeGeometry(0.21, 1.85, 10);
  outerGeo.rotateX(-Math.PI / 2);
  outerGeo.translate(0, 0, -0.92);
  const innerGeo = new THREE.ConeGeometry(0.11, 1.25, 8);
  innerGeo.rotateX(-Math.PI / 2);
  innerGeo.translate(0, 0, -0.62);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x00d8ff,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe6fcff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const makeFlame = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 0.36, -2.44);
    g.add(new THREE.Mesh(outerGeo, flameMat));
    g.add(new THREE.Mesh(innerGeo, coreMat));
    g.visible = false;
    return g;
  };
  const flameL = makeFlame(-0.43);
  const flameR = makeFlame(0.43);
  body.add(flameL, flameR);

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
      sp.position.x = wc.side * 0.14;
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
    tailMat,
    flameL,
    flameR,
    flameMat,
    wheels,
    frontPivots,
  };
}
