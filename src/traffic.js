import * as THREE from 'three';
import { mergeMeshes } from './batching.js';
import { LITE } from './scenery.js';
import { createContactShadowTexture, createHeadlightConeTexture } from './textures.js';
import { ROAD_HEIGHT, roll } from './wheels.js';

const profileCache = {};

// Distinct realistic civilian vehicle archetypes with real mass, dimensions & colors
export const TRAFFIC_TYPES = [
  { id: 'sedan',  label: 'Sedan',        width: 1.92, length: 4.55, mass: 1.25, baseSpeed: 29, colors: [0xdbe1e8, 0x1e2e46, 0x7d1920, 0x454d59, 0x1c2028, 0xe8e5dd] },
  { id: 'hatch',  label: 'Hatchback',    width: 1.84, length: 3.92, mass: 1.00, baseSpeed: 31, colors: [0xebb100, 0x147d96, 0xcf4134, 0x56606e, 0xf2f4f7, 0x227a4d] },
  { id: 'suv',    label: 'SUV',          width: 2.08, length: 4.88, mass: 1.85, baseSpeed: 27, colors: [0x1a382c, 0x172136, 0xb5a68b, 0x16181f, 0x626a75, 0x542026] },
  { id: 'pickup', label: 'Pickup Truck', width: 2.12, length: 5.38, mass: 2.10, baseSpeed: 24, colors: [0x992820, 0x274c70, 0xe9ecf0, 0x544434, 0x353b45] },
  { id: 'van',    label: 'Cargo Van',    width: 2.14, length: 5.48, mass: 2.25, baseSpeed: 22, colors: [0xf0f2f5, 0x1b4b91, 0xc2c8d1, 0x272c36, 0xcf8219] },
  { id: 'bus',    label: 'City Bus',     width: 2.48, length: 9.80, mass: 5.40, baseSpeed: 18, colors: [0x195ea8, 0xb82727, 0x177d62, 0xc98a16] },
];

// Build smoothly beveled extruded side profiles (+Z forward) for each realistic vehicle type
function extrudeProfile(shape, width, bevel = 0.08) {
  const depth = Math.max(0.4, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.72,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function getVehicleGeos(type) {
  if (profileCache[type.id]) return profileCache[type.id];
  const W = type.width;
  const L = type.length;
  const hl = L * 0.5;
  const b = new THREE.Shape();
  const g = new THREE.Shape();
  let wheelPos = [];
  let wheelR = 0.36;
  let wheelW = 0.26;
  let lightY = 0.66;

  if (type.id === 'sedan') {
    b.moveTo(-hl, 0.34);
    b.lineTo(hl - 0.12, 0.32);
    b.quadraticCurveTo(hl, 0.38, hl - 0.04, 0.64);
    b.quadraticCurveTo(hl - 0.18, 0.80, hl - 1.12, 0.88);
    b.lineTo(-hl + 0.92, 0.92);
    b.quadraticCurveTo(-hl + 0.12, 0.90, -hl + 0.02, 0.74);
    b.lineTo(-hl, 0.38);
    b.closePath();

    g.moveTo(-hl + 0.88, 0.88);
    g.lineTo(hl - 1.06, 0.86);
    g.quadraticCurveTo(hl - 1.48, 1.32, hl - 1.88, 1.38);
    g.lineTo(-hl + 1.56, 1.38);
    g.quadraticCurveTo(-hl + 1.12, 1.24, -hl + 0.88, 0.88);
    g.closePath();

    wheelR = 0.36; wheelW = 0.25; lightY = 0.64;
    wheelPos = [[-W * 0.46, wheelR, L * 0.30, -1], [W * 0.46, wheelR, L * 0.30, 1], [-W * 0.46, wheelR, -L * 0.30, -1], [W * 0.46, wheelR, -L * 0.30, 1]];
  } else if (type.id === 'hatch') {
    b.moveTo(-hl, 0.34);
    b.lineTo(hl - 0.12, 0.32);
    b.quadraticCurveTo(hl, 0.40, hl - 0.04, 0.66);
    b.quadraticCurveTo(hl - 0.22, 0.80, hl - 0.96, 0.88);
    b.lineTo(-hl + 0.18, 0.94);
    b.quadraticCurveTo(-hl, 0.90, -hl, 0.68);
    b.closePath();

    g.moveTo(-hl + 0.22, 0.90);
    g.lineTo(hl - 0.92, 0.86);
    g.quadraticCurveTo(hl - 1.36, 1.36, hl - 1.78, 1.42);
    g.lineTo(-hl + 0.56, 1.42);
    g.quadraticCurveTo(-hl + 0.26, 1.28, -hl + 0.22, 0.90);
    g.closePath();

    wheelR = 0.34; wheelW = 0.24; lightY = 0.62;
    wheelPos = [[-W * 0.46, wheelR, L * 0.31, -1], [W * 0.46, wheelR, L * 0.31, 1], [-W * 0.46, wheelR, -L * 0.32, -1], [W * 0.46, wheelR, -L * 0.32, 1]];
  } else if (type.id === 'suv') {
    b.moveTo(-hl, 0.42);
    b.lineTo(hl - 0.14, 0.38);
    b.quadraticCurveTo(hl, 0.46, hl - 0.02, 0.88);
    b.quadraticCurveTo(hl - 0.20, 1.06, hl - 1.15, 1.10);
    b.lineTo(-hl + 0.12, 1.12);
    b.quadraticCurveTo(-hl, 1.06, -hl, 0.42);
    b.closePath();

    g.moveTo(-hl + 0.18, 1.08);
    g.lineTo(hl - 1.08, 1.06);
    g.quadraticCurveTo(hl - 1.50, 1.68, hl - 1.88, 1.74);
    g.lineTo(-hl + 0.38, 1.74);
    g.quadraticCurveTo(-hl + 0.14, 1.56, -hl + 0.18, 1.08);
    g.closePath();

    wheelR = 0.43; wheelW = 0.29; lightY = 0.78;
    wheelPos = [[-W * 0.47, wheelR, L * 0.32, -1], [W * 0.47, wheelR, L * 0.32, 1], [-W * 0.47, wheelR, -L * 0.31, -1], [W * 0.47, wheelR, -L * 0.31, 1]];
  } else if (type.id === 'pickup') {
    b.moveTo(-hl, 0.44);
    b.lineTo(hl - 0.14, 0.40);
    b.quadraticCurveTo(hl, 0.48, hl - 0.02, 0.92);
    b.quadraticCurveTo(hl - 0.20, 1.08, hl - 1.32, 1.10);
    b.lineTo(-hl + 0.04, 1.08);
    b.lineTo(-hl, 0.44);
    b.closePath();

    g.moveTo(-0.35, 1.06);
    g.lineTo(hl - 1.28, 1.06);
    g.quadraticCurveTo(hl - 1.62, 1.66, hl - 1.92, 1.72);
    g.lineTo(-0.22, 1.72);
    g.lineTo(-0.35, 1.06);
    g.closePath();

    wheelR = 0.45; wheelW = 0.31; lightY = 0.80;
    wheelPos = [[-W * 0.47, wheelR, L * 0.33, -1], [W * 0.47, wheelR, L * 0.33, 1], [-W * 0.47, wheelR, -L * 0.30, -1], [W * 0.47, wheelR, -L * 0.30, 1]];
  } else if (type.id === 'van') {
    b.moveTo(-hl, 0.38);
    b.lineTo(hl - 0.12, 0.36);
    b.quadraticCurveTo(hl, 0.44, hl, 0.98);
    b.quadraticCurveTo(hl - 0.35, 1.88, hl - 0.95, 2.02);
    b.lineTo(-hl + 0.18, 2.04);
    b.quadraticCurveTo(-hl, 2.00, -hl, 1.78);
    b.closePath();

    g.moveTo(hl - 0.92, 1.08);
    g.lineTo(hl - 0.08, 1.06);
    g.quadraticCurveTo(hl - 0.34, 1.68, hl - 0.78, 1.76);
    g.lineTo(hl - 1.08, 1.76);
    g.closePath();

    wheelR = 0.39; wheelW = 0.27; lightY = 0.76;
    wheelPos = [[-W * 0.47, wheelR, L * 0.32, -1], [W * 0.47, wheelR, L * 0.32, 1], [-W * 0.47, wheelR, -L * 0.31, -1], [W * 0.47, wheelR, -L * 0.31, 1]];
  } else {
    // Modern rounded aerodynamic City Coach Bus
    b.moveTo(-hl, 0.44);
    b.lineTo(hl - 0.16, 0.42);
    b.quadraticCurveTo(hl, 0.56, hl, 1.25);
    b.lineTo(hl, 2.52);
    b.quadraticCurveTo(hl, 2.78, hl - 0.36, 2.82);
    b.lineTo(-hl + 0.28, 2.82);
    b.quadraticCurveTo(-hl, 2.76, -hl, 2.48);
    b.closePath();

    g.moveTo(-hl + 0.28, 1.44);
    g.lineTo(hl - 0.06, 1.44);
    g.lineTo(hl - 0.06, 2.38);
    g.lineTo(-hl + 0.28, 2.38);
    g.closePath();

    wheelR = 0.48; wheelW = 0.34; lightY = 0.84;
    wheelPos = [[-W * 0.47, wheelR, L * 0.31, -1], [W * 0.47, wheelR, L * 0.31, 1], [-W * 0.47, wheelR, -L * 0.29, -1], [W * 0.47, wheelR, -L * 0.29, 1]];
  }

  const out = {
    bodyGeo: extrudeProfile(b, W, type.id === 'bus' ? 0.10 : 0.09),
    glassGeo: extrudeProfile(g, type.id === 'bus' ? W + 0.03 : W * 0.84, 0.05),
    wheelPos,
    wheelR,
    wheelW,
    lightY,
  };
  profileCache[type.id] = out;
  return out;
}

// Materials that look the same on every vehicle are shared by all of them
const MATS = {
  paint: new THREE.MeshStandardMaterial(), // placeholder, swapped for the vehicle's own paint
  tail: new THREE.MeshBasicMaterial({ color: 0xa81212 }), // placeholder, swapped per vehicle
  hazard: new THREE.MeshBasicMaterial({ color: 0x3b2400 }), // placeholder, swapped per vehicle
  trim: new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.6, metalness: 0.3 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    metalness: 0.9,
    roughness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.6,
  }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8dfe8, metalness: 0.94, roughness: 0.16 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.88 }),
  rotor: new THREE.MeshStandardMaterial({ color: 0x707988, metalness: 0.88, roughness: 0.35 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xf7fcff }),
  busSign: new THREE.MeshBasicMaterial({ color: 0xffb800 }),
  busRoof: new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.45 }),
};
const paintCache = new Map();
const vehicleCache = new Map();
let shadowMat = null;
let beamMat = null;

function getPaint(type, colorHex) {
  const boxy = type.id === 'bus' || type.id === 'van';
  const key = `${boxy}|${colorHex}`;
  if (!paintCache.has(key)) {
    paintCache.set(key, new THREE.MeshPhysicalMaterial({
      color: colorHex,
      metalness: boxy ? 0.35 : 0.72,
      roughness: boxy ? 0.28 : 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.38,
    }));
  }
  return paintCache.get(key);
}

const SPOKES = 8;

// Build each vehicle type once, merged by material. A wheel's tire, rotor and rim ring look the
// same at any rotation, so they join the static body and only the spokes spin.
function getVehiclePrototype(type) {
  if (vehicleCache.has(type.id)) return vehicleCache.get(type.id);
  const geos = getVehicleGeos(type);
  const W = type.width;
  const L = type.length;
  const model = new THREE.Group();
  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    model.add(m);
    return m;
  };

  // Sculpted beveled body + curved glass greenhouse (contact shadow handles grounding cleanly!)
  add(geos.bodyGeo, MATS.paint);
  add(geos.glassGeo, MATS.glass);

  // Subtle roof rails / trim / cargo bed
  if (type.id === 'suv') {
    const railGeo = new THREE.BoxGeometry(0.06, 0.08, L * 0.48);
    add(railGeo, MATS.chrome, -W * 0.32, 1.84, -0.3);
    add(railGeo, MATS.chrome, W * 0.32, 1.84, -0.3);
  } else if (type.id === 'pickup') {
    add(new THREE.BoxGeometry(W * 0.80, 0.14, L * 0.39), MATS.trim, 0, 1.12, -L * 0.28);
  } else if (type.id === 'bus') {
    add(new THREE.BoxGeometry(W * 0.56, 0.24, 0.08), MATS.busSign, 0, 2.58, L * 0.50);
    add(new THREE.BoxGeometry(W * 0.56, 0.22, 2.4), MATS.busRoof, 0, 2.94, 0.4);
  }

  // Front grille + license plates + side mirrors + chrome exhaust
  add(new THREE.BoxGeometry(W * 0.52, type.id === 'bus' ? 0.26 : 0.2, 0.08), MATS.trim, 0, geos.lightY - 0.12, L * 0.505);
  const plateGeo = new THREE.BoxGeometry(0.48, 0.14, 0.05);
  add(plateGeo, MATS.lamp, 0, 0.44, L * 0.51);
  add(plateGeo, MATS.lamp, 0, 0.52, -L * 0.51);
  if (type.id !== 'bus') {
    const mirGeo = new THREE.BoxGeometry(0.24, 0.1, 0.14);
    add(mirGeo, MATS.paint, -W * 0.52, geos.lightY + 0.34, L * 0.15);
    add(mirGeo, MATS.paint, W * 0.52, geos.lightY + 0.34, L * 0.15);
    add(new THREE.CylinderGeometry(0.055, 0.065, 0.22, 8).rotateX(Math.PI / 2), MATS.chrome, W * 0.28, 0.34, -L * 0.505);
  }

  // Headlights (+Z front) & Tail/Brake lights (-Z rear) & Amber Hazard Blinkers
  const hGeo = new THREE.BoxGeometry(0.40, 0.12, 0.08);
  const tGeo = new THREE.BoxGeometry(0.42, 0.13, 0.08);
  const hazGeo = new THREE.BoxGeometry(0.14, 0.11, 0.09);
  for (const s of [-1, 1]) {
    add(hGeo, MATS.lamp, s * W * 0.34, geos.lightY, L * 0.502);
    add(tGeo, MATS.tail, s * W * 0.34, geos.lightY, -L * 0.502);
    add(hazGeo, MATS.hazard, s * W * 0.43, geos.lightY - 0.1, -L * 0.504);
    add(hazGeo, MATS.hazard, s * W * 0.43, geos.lightY - 0.1, L * 0.504);
  }

  // Detailed multi-spoke alloy wheels + rotors
  const r = geos.wheelR;
  const w = geos.wheelW;
  const tireGeo = new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(r * 0.56, r * 0.56, 0.06, 12).rotateZ(Math.PI / 2);
  const rimRingGeo = new THREE.TorusGeometry(r * 0.62, r * 0.08, 6, 16).rotateY(Math.PI / 2);
  for (const [x, y, z, side] of geos.wheelPos) {
    add(tireGeo, MATS.tire, x, y, z);
    add(rotorGeo, MATS.rotor, x + side * 0.04, y, z);
    add(rimRingGeo, MATS.chrome, x + side * (w * 0.44), y, z);
  }
  const spokes = new THREE.Group();
  const spokeGeo = new THREE.BoxGeometry(0.05, r * 1.18, r * 0.14);
  for (let k = 0; k < SPOKES / 2; k++) {
    const sp = new THREE.Mesh(spokeGeo, MATS.chrome);
    sp.rotation.x = (k / SPOKES) * Math.PI * 2;
    spokes.add(sp);
  }

  const prototype = {
    parts: mergeMeshes(model.children, model),
    spokeGeo: mergeMeshes(spokes.children, spokes)[0].geometry,
    spokePos: geos.wheelPos.map(([x, y, z, side]) => [x + side * (w * 0.42), y, z]),
    wheelRadius: r,
    shadowGeo: new THREE.PlaneGeometry(W * 1.38, L * 1.22),
    beamGeo: new THREE.PlaneGeometry(W * 2.8, 14).rotateX(-Math.PI / 2).rotateY(Math.PI),
  };
  vehicleCache.set(type.id, prototype);
  return prototype;
}

export function createTrafficMesh(type, colorHex, { nightMode = false } = {}) {
  if (!shadowMat) {
    shadowMat = new THREE.MeshBasicMaterial({ map: createContactShadowTexture(), transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  }
  if (!beamMat && nightMode) {
    beamMat = new THREE.MeshBasicMaterial({
      map: createHeadlightConeTexture(),
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  const proto = getVehiclePrototype(type);
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = ROAD_HEIGHT;
  root.add(body);

  // Soft contact shadow right on the asphalt, any higher and it would hide the bottom of the tires
  const shadow = new THREE.Mesh(proto.shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = ROAD_HEIGHT + 0.04;
  shadow.renderOrder = 1;
  root.add(shadow);

  const paintMat = getPaint(type, colorHex);
  const tailMat = MATS.tail.clone();
  const hazardMat = MATS.hazard.clone();
  for (const { material, geometry } of proto.parts) {
    const own = material === MATS.paint ? paintMat
      : material === MATS.tail ? tailMat
      : material === MATS.hazard ? hazardMat
      : material;
    const part = new THREE.Mesh(geometry, own);
    part.castShadow = material === MATS.paint && !nightMode && !LITE;
    body.add(part);
  }

  const wheels = proto.spokePos.map(([x, y, z]) => {
    const spokes = new THREE.Mesh(proto.spokeGeo, MATS.chrome);
    spokes.position.set(x, y, z);
    body.add(spokes);
    return spokes;
  });

  // Soft feathered headlight projection on Neon Harbor
  if (nightMode) {
    const beam = new THREE.Mesh(proto.beamGeo, beamMat);
    beam.position.set(0, 0.17, type.length * 0.5 + 7.0);
    beam.renderOrder = 3;
    body.add(beam);
  }

  // Geometry and all other materials are shared between vehicles
  const dispose = () => {
    tailMat.dispose();
    hazardMat.dispose();
  };

  return { root, body, wheels, wheelRadius: proto.wheelRadius, tailMat, hazardMat, colorHex, dispose };
}

export function spawnTraffic(track, density = 'light') {
  const count = density === 'heavy' ? 16 : density === 'light' ? 8 : 0;
  if (count === 0) return [];

  const n = track.samples.length;
  const nightMode = track.def.theme === 'night';
  const laneOffsets = [
    track.roadHalf * 0.52,
    -track.roadHalf * 0.06,
    -track.roadHalf * 0.56,
  ];

  const list = [];
  for (let i = 0; i < count; i++) {
    const roll = Math.random();
    const typeIdx = roll < 0.24 ? 0 : roll < 0.44 ? 1 : roll < 0.64 ? 2 : roll < 0.78 ? 3 : roll < 0.90 ? 4 : 5;
    const type = TRAFFIC_TYPES[typeIdx];
    const color = type.colors[Math.floor(Math.random() * type.colors.length)];

    const t = 0.07 + (i / count) * 0.84;
    const sIdx = Math.floor(t * n) % n;
    const sample = track.samples[sIdx];

    const isOncoming = density === 'heavy' && i % 4 === 2 && type.id !== 'bus';
    const laneOffset = isOncoming ? laneOffsets[2] : laneOffsets[i % 2 === 0 ? 0 : 1];

    const mesh = createTrafficMesh(type, color, { nightMode });
    const baseSpeed = type.baseSpeed * (0.88 + Math.random() * 0.26) * (isOncoming ? 0.78 : 1.0);

    const pos = sample.point.clone().addScaledVector(sample.right, laneOffset);
    const dirSign = isOncoming ? -1 : 1;
    const yaw = Math.atan2(sample.tangent.x * dirSign, sample.tangent.z * dirSign);
    mesh.root.position.copy(pos);
    mesh.root.rotation.y = yaw;

    list.push({
      id: `traffic-${i}`,
      type,
      color,
      mesh,
      t,
      homeT: t,
      sIdx,
      laneOffset,
      dirSign,
      baseSpeed,
      speed: baseSpeed,
      pos,
      yaw,
      wheelSpin: 0,
      braking: false,
      hitCooldown: 0,
      nearMissCooldown: 0,
      // Dynamic crash physics state
      wrecked: false,
      wreckTimer: 0,
      vx: 0,
      vz: 0,
      angVel: 0,
      roll: 0,
      rollVel: 0,
      smokeAccum: 0,
    });
  }

  return list;
}

export function stepTraffic(traffic, track, dt, effects) {
  const n = track.samples.length;
  const totalLen = track.totalLength;
  const hazardBlink = Math.sin(performance.now() * 0.011) > 0;

  for (let i = 0; i < traffic.length; i++) {
    const v = traffic[i];
    v.hitCooldown = Math.max(0, v.hitCooldown - dt);
    v.nearMissCooldown = Math.max(0, v.nearMissCooldown - dt);

    if (v.wrecked) {
      // REAL physical sliding, spinning, body roll, smoke & flashing hazard lights!
      v.wreckTimer -= dt;
      v.vx *= Math.max(0, 1 - 1.9 * dt);
      v.vz *= Math.max(0, 1 - 1.9 * dt);
      v.angVel *= Math.max(0, 1 - 2.3 * dt);
      v.pos.x += v.vx * dt;
      v.pos.z += v.vz * dt;
      v.yaw += v.angVel * dt;

      // Damped spring roll settle
      v.rollVel += (-v.roll * 18 - v.rollVel * 4.5) * dt;
      v.roll += v.rollVel * dt;

      // Keep wrecked vehicle inside guardrails
      const q = track.query(v.pos.x, v.pos.z, v.sIdx);
      v.sIdx = q.index;
      v.t = q.t;
      v.pos.y += (v.vx * q.tangent.x + v.vz * q.tangent.z) * q.tangent.y * dt; // up and down the hills
      v.pos.y = THREE.MathUtils.lerp(v.pos.y, q.elevation, Math.min(1, dt * 16));
      const limit = track.barrierOffset - v.type.width * 0.55;
      if (q.absLateral > limit) {
        const s = Math.sign(q.lateral);
        const pen = q.absLateral - limit;
        v.pos.x -= q.right.x * s * pen;
        v.pos.z -= q.right.z * s * pen;
        const vn = v.vx * q.right.x * s + v.vz * q.right.z * s;
        if (vn > 0) {
          v.vx -= q.right.x * s * vn * 1.4;
          v.vz -= q.right.z * s * vn * 1.4;
          v.angVel += (Math.random() - 0.5) * 2;
        }
      }

      // Hood smoke & tire skid mark while sliding
      const spd = Math.hypot(v.vx, v.vz);
      v.wheelSpin = roll(v.wheelSpin, spd * dt, v.mesh.wheelRadius, SPOKES);
      if (effects) {
        v.smokeAccum += dt;
        if (v.smokeAccum > 0.14) {
          v.smokeAccum = 0;
          effects.emit({
            x: v.pos.x + Math.sin(v.yaw) * (v.type.length * 0.3),
            y: v.pos.y + 1.0,
            z: v.pos.z + Math.cos(v.yaw) * (v.type.length * 0.3),
            vx: (Math.random() - 0.5) * 1.2,
            vy: 2.2 + Math.random() * 1.5,
            vz: (Math.random() - 0.5) * 1.2,
            color: 0x626870,
            sizeStart: 0.7,
            sizeEnd: 2.6,
            life: 0.9,
            opacity: 0.45,
          });
        }
        v.skidAccum = spd > 6 ? (v.skidAccum || 0) + dt : 0;
        if (v.skidAccum >= 0.06) {
          const aside = v.type.width * 0.38;
          for (const side of [-aside, aside]) {
            effects.addSkid(v.pos.x + Math.cos(v.yaw) * side, v.pos.y, v.pos.z - Math.sin(v.yaw) * side, Math.atan2(v.vx, v.vz), spd * v.skidAccum * 1.06);
          }
          v.skidAccum = 0;
        }
      }

      v.mesh.root.position.copy(v.pos);
      // It lies on the slope of the road, whichever way it points
      const { x, y, z } = q.tangent;
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      v.mesh.root.rotation.set(-(fx * x + fz * z) * y, v.yaw, (fz * x - fx * z) * y, 'YXZ');
      v.mesh.body.rotation.z = v.roll;
      v.mesh.body.position.y = ROAD_HEIGHT + Math.abs(Math.sin(v.roll)) * v.type.width * 0.5; // it tips over its outer wheels
      v.mesh.wheels.forEach((w) => { w.rotation.x = v.wheelSpin; });
      v.mesh.tailMat.color.setHex(0xff2222);
      v.mesh.hazardMat.color.setHex(hazardBlink ? 0xffaa00 : 0x3b2400);

      // Smoothly recover back into active lane ahead after 4.8s so the race stays clean
      if (v.wreckTimer <= 0) {
        v.wrecked = false;
        v.roll = 0;
        v.rollVel = 0;
        v.angVel = 0;
        v.vx = 0;
        v.vz = 0;
        v.speed = v.baseSpeed * 0.7;
        v.mesh.body.rotation.z = 0;
        v.mesh.body.position.y = ROAD_HEIGHT;
        v.mesh.hazardMat.color.setHex(0x3b2400);
        v.t = (v.t + 0.16) % 1;
        const ni = Math.floor(v.t * n) % n;
        const ns = track.samples[ni];
        v.sIdx = ni;
        v.pos.copy(ns.point).addScaledVector(ns.right, v.laneOffset);
        v.yaw = Math.atan2(ns.tangent.x * v.dirSign, ns.tangent.z * v.dirSign);
      }
      continue;
    }

    // Normal smart lane driving with headway braking
    let targetSpd = v.baseSpeed;
    v.braking = false;
    for (let j = 0; j < traffic.length; j++) {
      if (i === j) continue;
      const o = traffic[j];
      if (o.wrecked && Math.abs(o.laneOffset - v.laneOffset) < 2.6) {
        // Brake for wrecked car ahead
        let dtA = (o.t - v.t) * v.dirSign;
        if (dtA < -0.5) dtA += 1;
        if (dtA > 0.5) dtA -= 1;
        if (dtA > 0 && dtA * totalLen < 22) {
          targetSpd = Math.min(targetSpd, 4);
          v.braking = true;
        }
        continue;
      }
      if (o.dirSign !== v.dirSign) continue;
      if (Math.abs(o.laneOffset - v.laneOffset) > 2.2) continue;

      let dtAhead = (o.t - v.t) * v.dirSign;
      if (dtAhead < -0.5) dtAhead += 1;
      if (dtAhead > 0.5) dtAhead -= 1;
      const distAhead = dtAhead * totalLen;
      const safeGap = (v.type.length + o.type.length) * 0.5 + 14;
      if (distAhead > 0 && distAhead < safeGap) {
        targetSpd = Math.min(targetSpd, Math.max(8, o.speed * 0.88));
        v.braking = true;
      }
    }

    const lookIdx = (v.sIdx + v.dirSign * 10 + n) % n;
    if (track.samples[lookIdx].curvature > 0.34) targetSpd *= 0.72;

    v.speed = THREE.MathUtils.lerp(v.speed, targetSpd, Math.min(1, dt * 3.5));
    v.t = (v.t + (v.speed * v.dirSign * dt) / totalLen + 1) % 1;

    const fIdx = v.t * n;
    const i0 = Math.floor(fIdx) % n;
    const i1 = (i0 + 1) % n;
    const frac = fIdx - Math.floor(fIdx);
    const s0 = track.samples[i0];
    const s1 = track.samples[i1];

    v.sIdx = i0;
    const px = THREE.MathUtils.lerp(s0.point.x, s1.point.x, frac);
    const py = THREE.MathUtils.lerp(s0.point.y, s1.point.y, frac);
    const pz = THREE.MathUtils.lerp(s0.point.z, s1.point.z, frac);
    const rx = THREE.MathUtils.lerp(s0.right.x, s1.right.x, frac);
    const rz = THREE.MathUtils.lerp(s0.right.z, s1.right.z, frac);
    const tx = THREE.MathUtils.lerp(s0.tangent.x, s1.tangent.x, frac);
    const tz = THREE.MathUtils.lerp(s0.tangent.z, s1.tangent.z, frac);

    v.pos.set(px + rx * v.laneOffset, py, pz + rz * v.laneOffset);
    v.yaw = Math.atan2(tx * v.dirSign, tz * v.dirSign);
    v.wheelSpin = roll(v.wheelSpin, v.speed * dt, v.mesh.wheelRadius, SPOKES);

    v.mesh.root.position.copy(v.pos);
    v.mesh.root.rotation.set(-THREE.MathUtils.lerp(s0.tangent.y, s1.tangent.y, frac) * v.dirSign, v.yaw, 0, 'YXZ');
    v.mesh.body.rotation.z = 0;
    v.mesh.wheels.forEach((w) => { w.rotation.x = v.wheelSpin; });
    v.mesh.tailMat.color.setHex(v.braking ? 0xff2222 : 0x991212);
    v.mesh.hazardMat.color.setHex(0x3b2400);
  }
}

export function resolveTrafficInteractions(racers, traffic, effects, onPlayerCrash, onNearMiss) {
  for (const r of racers) {
    for (const v of traffic) {
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const rx = -fz;
      const rz = fx;
      const relX = r.pos.x - v.pos.x;
      const relZ = r.pos.z - v.pos.z;
      const localX = relX * rx + relZ * rz;
      const localZ = relX * fx + relZ * fz;

      const halfW = v.type.width * 0.5 + 1.05;
      const halfL = v.type.length * 0.5 + 2.1;

      if (Math.abs(localX) < halfW && Math.abs(localZ) < halfL) {
        // Compute collision normal & push out proportionally by mass!
        const penX = halfW - Math.abs(localX);
        const penZ = halfL - Math.abs(localZ);
        let pushLocalX = 0;
        let pushLocalZ = 0;
        if (penX < penZ) pushLocalX = Math.sign(localX || 1) * (penX + 0.14);
        else pushLocalZ = Math.sign(localZ || 1) * (penZ + 0.14);

        const wx = pushLocalX * rx + pushLocalZ * fx;
        const wz = pushLocalX * rz + pushLocalZ * fz;

        const rMass = 1.3;
        const vMass = v.type.mass;
        const rShare = vMass / (rMass + vMass);
        const vShare = rMass / (rMass + vMass);

        r.pos.x += wx * rShare;
        r.pos.z += wz * rShare;
        v.pos.x -= wx * vShare;
        v.pos.z -= wz * vShare;

        const len = Math.max(0.001, Math.hypot(wx, wz));
        const nx = wx / len;
        const nz = wz / len;

        const vVx = v.wrecked ? v.vx : fx * v.speed;
        const vVz = v.wrecked ? v.vz : fz * v.speed;
        const rvx = r.vx - vVx;
        const rvz = r.vz - vVz;
        const relDot = rvx * nx + rvz * nz;
        const impactSpeed = Math.abs(relDot);

        if (relDot < 0) {
          const restitution = 0.52;
          const impulse = -(1 + restitution) * relDot / (1 / rMass + 1 / vMass);
          r.vx += (impulse / rMass) * nx;
          r.vz += (impulse / rMass) * nz;
          r.vx *= 0.84;
          r.vz *= 0.84;

          // Launch the traffic vehicle into a realistic physical crash spin!
          if (!v.wrecked) {
            v.vx = vVx;
            v.vz = vVz;
          }
          v.vx -= (impulse / vMass) * nx * 1.15;
          v.vz -= (impulse / vMass) * nz * 1.15;
          // Torque from off-center hit induces satisfying realistic spin + body roll
          const sideFactor = Math.sign(localX * localZ || 1);
          v.angVel += sideFactor * Math.min(7.5, (impactSpeed / vMass) * 0.24);
          v.rollVel += Math.sign(localX || 1) * Math.min(4.2, (impactSpeed / vMass) * 0.14);
          v.wrecked = true;
          v.wreckTimer = 4.6;
        }

        if (v.hitCooldown <= 0) {
          v.hitCooldown = 0.32;
          v.nearMissCooldown = 1.6;
          const strength = Math.min(1, Math.max(0.28, impactSpeed / 26));
          const isHeavy = impactSpeed > 26;
          if (effects) {
            effects.emitDebrisBurst(
              (r.pos.x + v.pos.x) * 0.5,
              r.pos.y,
              (r.pos.z + v.pos.z) * 0.5,
              v.color,
              r.color,
              isHeavy ? 36 : 16
            );
          }
          if (r.isPlayer && onPlayerCrash) {
            onPlayerCrash(strength, isHeavy, v.type.label, v);
          }
        }
      } else if (
        r.isPlayer &&
        !v.wrecked &&
        v.nearMissCooldown <= 0 &&
        v.hitCooldown <= 0 &&
        r.speed > 38 &&
        Math.abs(localX) < halfW + 1.85 &&
        Math.abs(localZ) < halfL + 1.2
      ) {
        v.nearMissCooldown = 2.0;
        r.driftScore += 150;
        r.nitro = Math.min(100, r.nitro + 8);
        if (onNearMiss) onNearMiss(v.type.label);
      }
    }
  }
}
