import * as THREE from 'three';
import { addGrain } from './asphalt.js';
import { getPBRSet } from './assets.js';
import { batchStaticGroup } from './batching.js';
import { BANDS } from './beat.js';
import { CityLights } from './citylights.js';
import { createTreeFactory } from './foliage.js';
import { createCrowd, createGrandstands } from './grandstand.js';
import { takesHeadlights } from './lamps.js';
import { createRaceMarshal } from './marshal.js';
import {
  createBarrierPBR,
  createBillboardTexture,
  createBuildingWindowTexture,
  createCheckerTexture,
  createChevronTexture,
  createCurbTexture,
  createDistanceBoardTexture,
  createLedTexture,
  createRoadTexture,
  createGroundTexture,
} from './textures.js';
import {
  LITE,
  createBalloonsAndBoats,
  createBoulderGeometry,
  createContainerTexture,
  createFlags,
  createGrass,
  createHalos,
  createHillMaterial,
  createHouseKit,
  createMountainRing,
  createNeonSigns,
  createShoulderTexture,
  createSkyline,
  getGlowTexture,
  createSnowMaterial,
  snowAmount,
} from './scenery.js';
import { createSky, createWater, fbm } from './sky.js';
import { Storm } from './storm.js';
import { MIRRORED, showInRoad, WetRoad } from './wetroad.js';

export const TRACK_DEFS = [
  {
    id: 'suncoast',
    name: 'Suncoast GP',
    tag: 'FAST COASTAL',
    lengthLabel: '1.8 KM',
    accent: '#ff8a00',
    seed: 2727089118, // of everything that is placed at random
    seats: [0x1d57ab, 0x1d57ab, 0x2f73cf, 0xe8edf2], // colors in the stands, the most common first
    theme: 'day',
    roadWidth: 18,
    shoulderWidth: 5.5,
    skyTop: '#0f5fc4',
    skyMid: '#4ea6ee',
    skyHorizon: '#cfe6f5',
    skyBottom: '#9fb7a0',
    cloudLit: '#ffffff',
    cloudShade: '#a3bcd6',
    cloudCover: 0.5,
    fogColor: '#c3dff2',
    fogDensity: 0.0012,
    envGround: '#6f7a62',
    sea: new THREE.Vector2(-0.88, -0.47),
    sunPos: new THREE.Vector3(-40, 150, -260),
    sunColor: '#ffe9bd',
    hemiSky: 0xd6ebff,
    hemiGround: 0x5f7a45,
    ambientInt: 0.7,
    sunInt: 3.5,
    groundBase: '#4c7c3f',
    groundAlt: '#6b9a4b',
    curbA: '#e02a27',
    curbB: '#f7f7f7',
    waterY: -5.5,
    waterColor: '#0b6fa6',
    shallowColor: '#35c3c4',
    points: [
      [0, 0, 0],
      [0, 0, -90],
      [25, 3, -175],
      [105, 8, -220],
      [185, 6, -185],
      [215, 2, -100],
      [165, 0, -20],
      [195, 5, 65],
      [160, 9, 145],
      [75, 4, 175],
      [15, 0, 115],
      [-4, 0, 60],
    ],
  },
  {
    id: 'alpine',
    name: 'Alpine Hairpins',
    tag: 'TECHNICAL',
    lengthLabel: '2.0 KM',
    accent: '#5ad1ff',
    seed: 3760390010, // of everything that is placed at random
    seats: [0xb5222b, 0xb5222b, 0xd6483f, 0xeef0f2], // colors in the stands, the most common first
    theme: 'alpine',
    roadWidth: 16.5,
    shoulderWidth: 5.0,
    skyTop: '#1556ac',
    skyMid: '#5fa3de',
    skyHorizon: '#c4dbee',
    skyBottom: '#8ea3b8',
    cloudLit: '#ffffff',
    cloudShade: '#9db3cc',
    cloudCover: 0.54,
    fogColor: '#b7d2ea',
    fogDensity: 0.00135,
    envGround: '#a9b5c2',
    sunPos: new THREE.Vector3(-180, 130, -160),
    sunColor: '#e8f3ff',
    hemiSky: 0xc2d8f0,
    hemiGround: 0x4b5563,
    ambientInt: 0.68,
    sunInt: 2.6,
    groundBase: '#5d6d68',
    groundAlt: '#d5e0e8',
    curbA: '#0b74d1',
    curbB: '#f2f6fa',
    waterY: null,
    points: [
      [0, 0, 0],
      [0, 0, -95],
      [-55, 6, -165],
      [-140, 14, -155],
      [-170, 18, -75],
      [-95, 16, -20],
      [-155, 10, 65],
      [-135, 3, 155],
      [-45, 0, 175],
      [55, 7, 150],
      [120, 4, 85],
      [60, 0, 45],
      [4, 0, 60],
    ],
  },
  {
    id: 'neon',
    name: 'Neon Harbor',
    tag: 'NIGHT SPEED',
    lengthLabel: '1.9 KM',
    accent: '#00f0ff',
    seed: 2732066075, // of everything that is placed at random
    seats: [0x17508a, 0x17508a, 0x2b8fb5, 0xb9d6e4], // colors in the stands, the most common first
    theme: 'night',
    roadWidth: 17.5,
    shoulderWidth: 4.5,
    skyTop: '#030717',
    skyMid: '#0f1743',
    skyHorizon: '#1f2349',
    skyBottom: '#0b0f22',
    cloudLit: '#4a3f86',
    cloudShade: '#12163a',
    cloudCover: 0.6,
    fogColor: '#1f2352',
    fogDensity: 0.0017,
    sea: new THREE.Vector2(-1, 0),
    sunPos: new THREE.Vector3(120, 160, 120),
    sunColor: '#8cb4ff',
    hemiSky: 0x3b4d8a,
    hemiGround: 0x161926,
    ambientInt: 0.5,
    sunInt: 0.9,
    groundBase: '#181c28',
    groundAlt: '#262d42',
    groundGrid: 'rgba(0,220,255,0.12)',
    curbA: '#00d9ff',
    curbB: '#ff1f8f',
    waterY: -3.2,
    waterColor: '#0a1230',
    points: [
      [0, 0, 0],
      [0, 0, -110],
      [35, 0, -195],
      [135, 0, -205],
      [210, 2, -140],
      [175, 4, -55],
      [95, 2, -25],
      [140, 0, 55],
      [195, 0, 130],
      [115, 0, 185],
      [25, 0, 155],
      [0, 0, 75],
    ],
  },
  {
    id: 'tokyo',
    name: 'Rainy Tokyo',
    tag: 'WET EXPRESSWAY',
    lengthLabel: '2.2 KM',
    accent: '#ff2f8f',
    seed: 474761552, // of everything that is placed at random
    seats: [0x6b2160, 0x6b2160, 0xb0357f, 0xd9c8dc], // colors in the stands, the most common first
    theme: 'night',
    rainy: true,
    roadWidth: 18.5,
    shoulderWidth: 4.0,
    skyTop: '#060817',
    skyMid: '#171640',
    skyHorizon: '#2a1c42',
    skyBottom: '#0b0e1e',
    cloudLit: '#5a3a72',
    cloudShade: '#15152f',
    cloudCover: 0.42,
    fogColor: '#262350',
    fogDensity: 0.0021,
    sea: new THREE.Vector2(-1, 0.1).normalize(),
    sunPos: new THREE.Vector3(-120, 140, 180),
    sunColor: '#ff70a6',
    hemiSky: 0x4b5c9e,
    hemiGround: 0x151828,
    ambientInt: 0.56,
    sunInt: 0.95,
    groundBase: '#121520',
    groundAlt: '#1e2438',
    groundGrid: 'rgba(255,47,143,0.12)',
    curbA: '#ff2f8f',
    curbB: '#ffffff',
    waterY: -3.5,
    waterColor: '#0b0f2a',
    points: [
      [0, 0, 0],
      [0, 0, -130],
      [-20, 2, -230],
      [75, 5, -275],
      [190, 4, -245],
      [255, 2, -165],
      [235, 0, -65],
      [155, 3, -10],
      [215, 6, 85],
      [175, 4, 175],
      [70, 1, 195],
      [-5, 0, 115],
    ],
  },
];

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeRibbonGeometry(samples, halfWStart, halfWEnd, yOffset, uScale, vScale) {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const normals = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices = new Uint32Array(n * 6);

  let dist = 0;
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    if (i > 0) {
      dist += s.point.distanceTo(samples[(i - 1) % n].point);
    }

    const pL = s.point.clone().addScaledVector(s.right, halfWStart);
    const pR = s.point.clone().addScaledVector(s.right, halfWEnd);
    pL.y += yOffset;
    pR.y += yOffset;

    const vi = i * 2 * 3;
    positions[vi] = pL.x;
    positions[vi + 1] = pL.y;
    positions[vi + 2] = pL.z;
    positions[vi + 3] = pR.x;
    positions[vi + 4] = pR.y;
    positions[vi + 5] = pR.z;

    normals[vi] = s.up.x;
    normals[vi + 1] = s.up.y;
    normals[vi + 2] = s.up.z;
    normals[vi + 3] = s.up.x;
    normals[vi + 4] = s.up.y;
    normals[vi + 5] = s.up.z;

    const ui = i * 2 * 2;
    const v = dist * vScale;
    uvs[ui] = 0;
    uvs[ui + 1] = v;
    uvs[ui + 2] = uScale;
    uvs[ui + 3] = v;

    if (i < n) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      const ii = i * 6;
      indices[ii] = a;
      indices[ii + 1] = b;
      indices[ii + 2] = c;
      indices[ii + 3] = b;
      indices[ii + 4] = d;
      indices[ii + 5] = c;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

// Upright band along the road that faces the middle of it
function makeStripGeometry(samples, offset, bottom, top, vScale) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let dist = 0;
  for (let i = 0; i <= samples.length; i++) {
    const { point, right } = samples[i % samples.length];
    if (i) dist += point.distanceTo(samples[i - 1].point);
    for (const height of [bottom, top]) {
      positions.push(point.x + right.x * offset, point.y + height, point.z + right.z * offset);
      uvs.push(height === top ? 1 : 0, dist * vScale);
    }
    if (i === samples.length) break;
    const a = i * 2;
    if (offset > 0) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    else indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Patch of light lying on the road around sample `i`, following every bend and bump
function makeLightPoolGeometry(samples, i, center, halfWidth) {
  const REACH = 5;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let k = -REACH; k <= REACH; k++) {
    const { point, right } = samples[(i + k + samples.length) % samples.length];
    for (const edge of [-1, 1]) {
      const off = center + edge * halfWidth;
      positions.push(point.x + right.x * off, point.y + 0.14, point.z + right.z * off);
      uvs.push((edge + 1) / 2, (k + REACH) / (REACH * 2));
    }
    if (k < REACH) {
      const a = (k + REACH) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Guardrail along one side of the road: its front, its top and its back. The picture on it (see
// createBarrierPBR) goes on along the road.
function makeWallGeometry(samples, offset, height, thickness, pictureLength) {
  const n = samples.length;
  const side = Math.sign(offset);
  const back = offset + side * thickness;
  const faces = [ // lower and upper edge as [offset, height, place in the picture], direction it faces
    { low: [offset, 0, 0], high: [offset, height, 1], facing: -side, flip: side > 0 },
    { low: [offset, height, 0.99], high: [back, height, 0.99], facing: 0, flip: side > 0 },
    { low: [back, 0, 0], high: [back, height, 1], facing: side, flip: side < 0 },
  ];
  const total = samples.reduce((sum, { point }, i) => sum + point.distanceTo(samples[(i + 1) % n].point), 0);
  const pictures = Math.round(total / pictureLength) / total; // the ends have to meet

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (const { low, high, facing, flip } of faces) {
    const first = positions.length / 3;
    let along = 0;
    for (let i = 0; i <= n; i++) {
      const { point, right } = samples[i % n];
      for (const [aside, up, v] of [low, high]) {
        positions.push(point.x + right.x * aside, point.y + up, point.z + right.z * aside);
        normals.push(right.x * facing, facing ? 0 : 1, right.z * facing);
        uvs.push(along * pictures, v);
      }
      along += point.distanceTo(samples[(i + 1) % n].point);
      if (i === n) break;
      const a = first + i * 2;
      indices.push(...(flip ? [a, a + 3, a + 2, a, a + 1, a + 3] : [a, a + 2, a + 3, a, a + 3, a + 1]));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function buildTrack(def) {
  const controlPts = def.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  const SAMPLE_COUNT = 480;
  const samples = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
    samples.push({ i, t, point, tangent, right, up, curvature: 0 });
  }

  // Compute signed curvature magnitude for AI cornering & curbs
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 4 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 4) % SAMPLE_COUNT];
    const dot = THREE.MathUtils.clamp(prev.tangent.dot(next.tangent), -1, 1);
    const angle = Math.acos(dot);
    samples[i].curvature = angle;
  }

  const group = new THREE.Group();
  const roadHalf = def.roadWidth * 0.5;
  const barrierOffset = roadHalf + def.shoulderWidth;

  const isNight = def.theme === 'night';
  const lights = isNight ? new CityLights(totalLength) : null; // everything that glows with the music
  const wet = def.rainy ? new WetRoad(LITE) : null;
  const isDay = def.theme === 'day';
  const isAlpine = def.theme === 'alpine';

  // Middle of the circuit: distant scenery is arranged around it
  const bounds = new THREE.Box3().setFromPoints(samples.map((s) => s.point));
  const center = bounds.getCenter(new THREE.Vector3()).setY(0);
  // Which side of the road is the outside of the loop (+1 = right)
  let area = 0;
  samples.forEach((s, i) => {
    const n = samples[(i + 1) % SAMPLE_COUNT].point;
    area += s.point.x * n.z - n.x * s.point.z;
  });
  const outerSign = area > 0 ? -1 : 1;

  const sky = createSky(def);
  group.add(sky);

  // Lights (sun shadow frustum follows player car in main.js for razor-sharp shadows everywhere)
  const hemi = new THREE.HemisphereLight(def.hemiSky, def.hemiGround, def.ambientInt);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(def.sunColor, def.sunInt);
  sun.position.copy(def.sunPos);
  sun.castShadow = true;
  const sSize = LITE ? 512 : 2048;
  sun.shadow.mapSize.set(sSize, sSize);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  const sBound = 85;
  sun.shadow.camera.left = -sBound;
  sun.shadow.camera.right = sBound;
  sun.shadow.camera.top = sBound;
  sun.shadow.camera.bottom = -sBound;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  group.add(sun);
  group.add(sun.target);

  // How far a point lies towards the open sea, 0 (inland) to 1 (coast)
  const seaward = (x, z) => {
    if (!def.sea) return 0;
    const dx = x - center.x;
    const dz = z - center.z;
    return THREE.MathUtils.smoothstep((dx * def.sea.x + dz * def.sea.y) / Math.max(1, Math.hypot(dx, dz)), -0.1, 0.35);
  };

  // Terrain sculpted around the track: flat beside the road, rolling further out, dropping into the sea
  const terrainSize = 900;
  const terrainSegs = 120;
  const cellSize = terrainSize / terrainSegs;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(center.x, 0, center.z);

  const corridor = barrierOffset + 12;
  const tPos = terrainGeo.attributes.position;
  const roadDist = new Float32Array(tPos.count);
  for (let vi = 0; vi < tPos.count; vi++) {
    const vx = tPos.getX(vi);
    const vz = tPos.getZ(vi);

    let minDistSq = Infinity;
    let nearest = samples[0];
    for (let si = 0; si < SAMPLE_COUNT; si += 2) {
      const p = samples[si].point;
      const dx = vx - p.x;
      const dz = vz - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearest = samples[si];
      }
    }
    const minDist = Math.sqrt(minDistSq);
    roadDist[vi] = minDist;
    let y = nearest.point.y - 0.35;

    if (minDist > corridor) {
      let targetY;
      if (isAlpine) targetY = -4 + fbm(vx * 0.009 + 20, vz * 0.009 + 20, 4, 31) * 46;
      else if (isDay) targetY = -3 + fbm(vx * 0.009 + 20, vz * 0.009 + 20, 4, 17) * 21;
      else targetY = -0.6;
      y = THREE.MathUtils.lerp(y, targetY, THREE.MathUtils.smoothstep(minDist, corridor, corridor + 70));

      const lateral = (vx - nearest.point.x) * nearest.right.x + (vz - nearest.point.z) * nearest.right.z;
      if (def.sea && lateral * outerSign > 0) {
        const coast = seaward(vx, vz) * THREE.MathUtils.smoothstep(minDist, corridor + 12, corridor + (isNight ? 34 : 64));
        y = THREE.MathUtils.lerp(y, def.waterY - 9, coast);
      }
    }
    tPos.setY(vi, y);
  }
  terrainGeo.computeVertexNormals();

  // Exact height of the terrain surface, so that props never float or sink
  const groundHeight = (x, z) => {
    const gx = THREE.MathUtils.clamp((x - center.x + terrainSize / 2) / cellSize, 0, terrainSegs - 0.001);
    const gz = THREE.MathUtils.clamp((z - center.z + terrainSize / 2) / cellSize, 0, terrainSegs - 0.001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const at = (cx, cz) => tPos.getY(cz * (terrainSegs + 1) + cx);
    const b = at(ix, iz + 1);
    const d = at(ix + 1, iz);
    if (fx + fz <= 1) {
      const a = at(ix, iz);
      return a + (d - a) * fx + (b - a) * fz;
    }
    const c = at(ix + 1, iz + 1);
    return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
  };

  // Vertex colors tint the photographic ground textures: lush and dry grass, beaches, snow and rock
  const tColors = new Float32Array(tPos.count * 3);
  const tint = new THREE.Color();
  const grassLush = new THREE.Color(0.2, 0.62, 0.2);
  const grassDry = new THREE.Color(0.46, 0.84, 0.32);
  const sand = new THREE.Color(1.75, 1.95, 2.2);
  for (let vi = 0; vi < tPos.count; vi++) {
    const x = tPos.getX(vi);
    const y = tPos.getY(vi);
    const z = tPos.getZ(vi);
    const n = fbm(x * 0.022 + 7, z * 0.022 + 7, 3, 41);
    if (isDay) {
      tint.lerpColors(grassLush, grassDry, THREE.MathUtils.smoothstep(n, 0.4, 0.68));
      tint.lerp(sand, 1 - THREE.MathUtils.smoothstep(y + (n - 0.5) * 2, def.waterY + 1.2, def.waterY + 3.6));
    } else if (isAlpine) {
      tint.setScalar(snowAmount(terrainGeo.attributes.normal.getY(vi), 0.1));
    } else {
      tint.setScalar(1.6 + n * 2.2);
    }
    tint.toArray(tColors, vi * 3);
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));

  // Real Poly Haven Photographic Terrain PBR (grass on Suncoast, snow on Alpine), paved harbor on Night
  let terrainMat;
  if (isDay) {
    const grass = getPBRSet('grass', 60, 60);
    terrainMat = new THREE.MeshLambertMaterial({
      map: grass.map,
      normalMap: grass.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      vertexColors: true,
    });
  } else if (isAlpine) {
    const snow = getPBRSet('snow', 50, 50);
    terrainMat = createSnowMaterial(snow.map, snow.normalMap, 1.3, 0.35);
  } else {
    terrainMat = new THREE.MeshLambertMaterial({
      map: createGroundTexture(def.groundBase, def.groundAlt, def.groundGrid),
      vertexColors: true,
    });
  }
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Open water: the sea on Suncoast, the harbor with the city skyline at night
  const skyline = isNight ? createSkyline({ ...def, center }) : null;
  if (skyline) group.add(skyline);
  let depthMap = null;
  if (def.waterY != null) {
    const RANGE = 9;
    const side = terrainSegs + 1;
    const data = new Uint8Array(side * side);
    for (let i = 0; i < data.length; i++) data[i] = THREE.MathUtils.clamp(((def.waterY - tPos.getY(i)) / RANGE) * 255, 0, 255);
    depthMap = new THREE.DataTexture(data, side, side, THREE.RedFormat);
    depthMap.unpackAlignment = 1;
    depthMap.magFilter = depthMap.minFilter = THREE.LinearFilter;
    depthMap.needsUpdate = true;
    group.add(createWater(def, {
      depth: { map: depthMap, x: center.x - terrainSize / 2, z: center.z - terrainSize / 2, size: terrainSize, range: RANGE },
      skyline: skyline ? skyline.material.map : null,
    }));
  }

  // Road: a painted picture of its whole width, with the grain of real asphalt
  const roadGeo = makeRibbonGeometry(samples, -roadHalf, roadHalf, 0.04, 1, 0.048);
  const roadMat = new THREE.MeshStandardMaterial({
    // Sunlit tarmac is lighter and warmer than its night version
    color: isDay ? new THREE.Color(2.1, 1.85, 1.55) : isAlpine ? new THREE.Color(1.5, 1.42, 1.32) : 0xffffff,
    map: createRoadTexture(def.theme),
    normalScale: new THREE.Vector2(def.rainy ? 0.5 : 0.9, def.rainy ? 0.5 : 0.9),
    roughness: def.rainy ? 0.2 : def.theme === 'night' ? 0.6 : 0.8,
    metalness: def.rainy ? 0.42 : def.theme === 'night' ? 0.1 : 0.06,
    envMapIntensity: def.rainy ? 0.7 : def.theme === 'night' ? 0.62 : 0.85,
  });
  if (wet) wet.soak(roadMat, 1);
  addGrain(roadMat, def.roadWidth, 1 / 0.048);
  if (isNight) takesHeadlights(roadMat, def.rainy ? 4 : 3);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Gravel/Asphalt Runoff Shoulder Ribbon (clean vertical separation stops Z-fighting!)
  const shoulderGeo = makeRibbonGeometry(samples, -barrierOffset, barrierOffset, -0.05, 1, 0.08);
  const shoulderMat = new THREE.MeshLambertMaterial({ map: createShoulderTexture(def) });
  if (wet) wet.soak(shoulderMat, 0.8);
  if (isNight) takesHeadlights(shoulderMat, 2.4);
  const shoulderMesh = new THREE.Mesh(shoulderGeo, shoulderMat);
  shoulderMesh.receiveShadow = true;
  group.add(shoulderMesh);

  // Curbs
  const curbTex = createCurbTexture(def.curbA, def.curbB);
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.65,
    emissive: def.theme === 'night' ? new THREE.Color(def.curbA) : new THREE.Color(0x000000),
    emissiveIntensity: def.theme === 'night' ? 0.35 : 0,
  });
  if (lights) lights.wave(curbMat, 0.11);
  const curbL = new THREE.Mesh(makeRibbonGeometry(samples, -roadHalf - 1.35, -roadHalf + 0.05, 0.125, 1, 0.11), curbMat);
  const curbR = new THREE.Mesh(makeRibbonGeometry(samples, roadHalf - 0.05, roadHalf + 1.35, 0.125, 1, 0.11), curbMat);
  curbL.receiveShadow = true;
  curbR.receiveShadow = true;
  group.add(curbL, curbR);

  // Guardrails
  const barrierPBR = createBarrierPBR(def.theme);
  const barrierMat = new THREE.MeshStandardMaterial({
    ...barrierPBR,
    roughness: 0.46,
    metalness: isNight ? 0.35 : 0.3,
    envMapIntensity: isNight ? 0.55 : 0.9,
  });
  const wallL = new THREE.Mesh(makeWallGeometry(samples, -barrierOffset, 1.4, 0.32, 8), barrierMat);
  const wallR = new THREE.Mesh(makeWallGeometry(samples, barrierOffset, 1.4, 0.32, 8), barrierMat);
  wallL.castShadow = true;
  wallR.castShadow = true;
  wallL.receiveShadow = true;
  wallR.receiveShadow = true;
  group.add(wallL, wallR);

  // At night a strip of light runs along them, right below the top edge
  if (isNight) {
    const railMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    if (lights) lights.wave(railMat, 0.05);
    for (const side of [-1, 1]) group.add(new THREE.Mesh(makeStripGeometry(samples, side * (barrierOffset - 0.03), 1.26, 1.37, 0.05), railMat));
  }

  // Start / Finish checkered strip, painted on the road. The race starter stands on it, so it has to lie
  // flat, without a polygon offset, which would cover the soles of her shoes.
  const s0 = samples[0];
  const checker = new THREE.Mesh(
    new THREE.PlaneGeometry(def.roadWidth, 4.2),
    new THREE.MeshLambertMaterial({ map: createCheckerTexture() })
  );
  checker.receiveShadow = true;
  checker.position.copy(s0.point);
  checker.position.y += 0.048; // the road is at 0.04
  checker.rotation.order = 'YXZ';
  const startYaw = Math.atan2(s0.tangent.x, s0.tangent.z);
  checker.rotation.y = startYaw;
  checker.rotation.x = -Math.PI / 2;
  group.add(checker);

  // Start / Finish Gantry Arch with 3 live countdown bulbs
  const gantry = new THREE.Group();
  gantry.position.copy(s0.point);
  gantry.rotation.y = startYaw;

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1b202b, roughness: 0.45, metalness: 0.7 });
  const pillarGeo = new THREE.BoxGeometry(1.4, 9.5, 1.6);
  const pLeft = new THREE.Mesh(pillarGeo, pillarMat);
  pLeft.position.set(-barrierOffset + 0.4, 4.75, 0);
  pLeft.castShadow = true;
  const pRight = pLeft.clone();
  pRight.position.x = barrierOffset - 0.4;
  gantry.add(pLeft, pRight);

  // Race starter: starts the race from the middle of the road, then watches from a podium at the line,
  // angled toward the approaching cars
  const marshal = createRaceMarshal({
    accentHex: def.theme === 'night' ? 0x00d4ff : 0xff2d20,
    start: s0,
    podiumPos: s0.point.clone().addScaledVector(s0.right, barrierOffset - 2.35).addScaledVector(s0.tangent, -1.6),
    podiumYaw: startYaw + Math.PI * 0.72,
    roadHalf,
  });
  group.add(marshal.root);

  const bannerTex = createBillboardTexture('APEX GT', def.name.toUpperCase(), '#101622', def.accent);
  const cross = new THREE.Mesh(
    new THREE.BoxGeometry(barrierOffset * 2 + 1.2, 2.8, 1.7),
    [
      pillarMat, pillarMat, pillarMat, pillarMat,
      new THREE.MeshStandardMaterial({ map: bannerTex, emissive: new THREE.Color(0x222222) }),
      new THREE.MeshStandardMaterial({ map: bannerTex, emissive: new THREE.Color(0x222222) }),
    ]
  );
  cross.position.set(0, 8.8, 0);
  cross.castShadow = true;
  gantry.add(cross);

  const gantryLights = [];
  const ledMap = createLedTexture();
  const housing = new THREE.MeshStandardMaterial({ name: 'housing', color: 0x14171d, roughness: 0.6, metalness: 0.3 });
  const hood = new THREE.MeshStandardMaterial({ name: 'hood', color: 0x14171d, roughness: 0.6, side: THREE.DoubleSide });
  const visor = new THREE.CylinderGeometry(0.6, 0.6, 0.34, 28, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2); // upper half
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 2;
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), housing);
    hanger.position.set(x, 7.25, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.42, 0.5), housing);
    box.position.set(x, 6.4, 0);
    gantry.add(hanger, box);

    const lens = new THREE.MeshBasicMaterial({ color: 0x262933, map: ledMap });
    const glow = new THREE.MeshBasicMaterial({ map: getGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: isNight ? 0.55 : 0.3 });
    glow.color = lens.color; // always shines in the color of the lamp
    for (const front of [-1, 1]) {
      const turn = front > 0 ? 0 : Math.PI;
      const rim = new THREE.Mesh(visor, hood);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.54, 28), lens);
      const shine = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), glow);
      disc.position.set(x, 6.4, front * 0.256);
      rim.position.set(x, 6.4, front * 0.41);
      shine.position.set(x, 6.4, front * 0.46);
      disc.rotation.y = turn;
      shine.rotation.y = turn;
      gantry.add(rim, disc, shine);
    }
    gantryLights.push(lens);
  }
  group.add(gantry);

  // Starting grid box markings
  const gridMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 });
  for (let i = 0; i < 4; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const distBack = 10 + row * 9.5;
    const gi = (SAMPLE_COUNT - Math.round((distBack / totalLength) * SAMPLE_COUNT)) % SAMPLE_COUNT;
    const gs = samples[gi];
    const box = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.35), gridMat);
    box.position.copy(gs.point).addScaledVector(gs.right, col * 3.8);
    box.position.y += 0.135;
    box.rotation.order = 'YXZ';
    box.rotation.y = Math.atan2(gs.tangent.x, gs.tangent.z);
    box.rotation.x = -Math.PI / 2;
    group.add(box);
  }

  // Helper to check if a world point is safely clear of the entire road corridor
  const isClearOfTrack = (x, z, margin) => {
    const mSq = (barrierOffset + margin) * (barrierOffset + margin);
    for (let i = 0; i < SAMPLE_COUNT; i += 3) {
      const p = samples[i].point;
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < mSq) return false;
    }
    return true;
  };

  const rand = seededRandom(def.seed);

  // Grandstands along the start straight and outside the fast corners, filled with spectators
  const buildGrandstand = createGrandstands({ night: isNight });
  const seatMatrices = [];
  const occupied = []; // spots that trees and buildings must stay away from
  const stand = (idx, side) => {
    const st = samples[(idx + SAMPLE_COUNT) % SAMPLE_COUNT];
    const pos = st.point.clone().addScaledVector(st.right, side * (barrierOffset + 11.5));
    // The whole footprint has to be clear of the road, not just its middle
    for (const along of [-15, 0, 15]) {
      if (!isClearOfTrack(pos.x + st.tangent.x * along, pos.z + st.tangent.z * along, 5)) return;
    }
    const { group: gs, seats } = buildGrandstand();
    gs.position.copy(pos);
    gs.position.y = groundHeight(pos.x, pos.z) + 0.1;
    gs.rotation.y = Math.atan2(st.tangent.x, st.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);
    gs.updateMatrix();
    group.add(gs);
    occupied.push({ x: pos.x, z: pos.z, r: 21 });
    const facing = new THREE.Matrix4().makeRotationY(Math.PI);
    seatMatrices.push(seats.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(x, y, z).premultiply(gs.matrix).multiply(facing)));
  };
  stand(9, 1);
  stand(23, 1);
  stand(-16, -1);
  stand(-18, 1);
  stand(24, -1);
  for (let i = 60; i < SAMPLE_COUNT - 60; i += 90) stand(i, outerSign);
  const crowd = createCrowd(seatMatrices, { night: isNight, colors: def.seats, rand: seededRandom(7) });
  group.add(crowd.group);

  // Overhead trackside light poles (glowing especially on Neon Harbor)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, metalness: 0.6, roughness: 0.4 });
  const lampColor = def.theme === 'night' ? 0x8ef7ff : 0xfff5da;
  const lampMat = isNight ? new THREE.MeshBasicMaterial({ color: lampColor }) : new THREE.MeshLambertMaterial({ color: 0xc4ccd4 });
  const lamps = []; // positions of the glowing night lamps, lit by a small pool of real lights
  const halos = [];
  const poolMats = new Map();
  for (let i = 0; i < SAMPLE_COUNT; i += 24) {
    const s = samples[i];
    const side = (i / 24) % 2 === 0 ? 1 : -1;
    const base = s.point.clone().addScaledVector(s.right, side * (barrierOffset + 1.4));
    const pole = new THREE.Group();
    pole.position.copy(base);
    pole.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 8.8, 6), poleMat);
    post.position.y = 4.4;
    pole.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 0.22), poleMat);
    arm.position.set(side * 2.5, 8.7, 0);
    pole.add(arm);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 0.6), lampMat);
    bulb.position.set(side * 4.6, 8.55, 0);
    pole.add(bulb);

    group.add(pole);

    if (isNight) {
      // Every lamp gets a halo and a pool of light on the road, which cost next to nothing
      const color = i % 48 !== 0 ? 0xffd9a0 : i % 96 === 0 ? 0x00d9ff : 0xff2fa8;
      halos.push({ position: base.clone().addScaledVector(s.right, -side * 4.6).setY(base.y + 8.4), color });
      if (!poolMats.has(color)) {
        poolMats.set(color, new THREE.MeshBasicMaterial({
          map: getGlowTexture(), color, transparent: true, opacity: def.rainy ? 0.15 : 0.13, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        lights.opacity(poolMats.get(color), 0.7, 1.9);
      }
      group.add(new THREE.Mesh(makeLightPoolGeometry(samples, i, side * roadHalf * 0.3, def.roadWidth * 0.575), poolMats.get(color)));
    }

    if (def.theme === 'night' && i % 48 === 0) {
      lamps.push({
        position: base.clone().add(new THREE.Vector3(0, 7.5, 0)),
        color: new THREE.Color(i % 96 === 0 ? 0x00d9ff : 0xff2fa8),
        dist: 0,
      });
    }
  }

  // Every light is evaluated for every pixel on screen, so only the lamps nearest the player get a
  // real light. Each fades out before it is handed to another lamp, so the swap is never visible.
  const lampLights = [];
  let lampPower = 1;
  if (lights) lights.pulse((k) => { lampPower = k; }, 0.75, 1.7);
  for (let i = 0; i < Math.min(4, lamps.length); i++) {
    const light = new THREE.PointLight(0xffffff, 0, 55, 1.3);
    lampLights.push(light);
    group.add(light);
  }
  function updateLamps(pos) {
    if (!lampLights.length) return;
    for (const lamp of lamps) lamp.dist = lamp.position.distanceTo(pos);
    lamps.sort((a, b) => a.dist - b.dist);
    const next = lamps[lampLights.length];
    const limit = next ? next.dist : Infinity;
    lampLights.forEach((light, i) => {
      const lamp = lamps[i];
      light.position.copy(lamp.position);
      light.color.copy(lamp.color);
      light.intensity = 12 * lampPower * (next ? Math.min(1, (limit - lamp.dist) / (limit * 0.25)) : 1);
    });
  }

  // Sponsor billboards on high-curvature apex outsides
  const adTexts = [
    ['NITRO X', 'DRIFT TO CHARGE', '#101828', '#00d4ff'],
    ['APEX GT', 'FULL THROTTLE', '#1b1114', '#ff3b30'],
    ['TURBO LAB', 'ENGINEERED SPEED', '#121a14', '#22e66a'],
    ['VORTEX', 'RACE SERIES', '#1e1910', '#ffc400'],
  ];
  const adMats = adTexts.map(([t, sub, bg, ac]) => new THREE.MeshBasicMaterial({ map: createBillboardTexture(t, sub, bg, ac) }));
  let adCount = 0;
  for (let i = 20; i < SAMPLE_COUNT - 20; i += 32) {
    const s = samples[i];
    if (s.curvature < 0.24) continue;
    const prev = samples[(i - 4 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const crossY = prev.tangent.x * s.tangent.z - prev.tangent.z * s.tangent.x;
    const outerSide = crossY > 0 ? 1 : -1;
    const pos = s.point.clone().addScaledVector(s.right, outerSide * (barrierOffset + 2.4));

    const board = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.2, 0.45), adMats[adCount % adMats.length]);
    adCount++;
    board.position.copy(pos);
    board.position.y += 2.6;
    board.rotation.y = Math.atan2(s.tangent.x, s.tangent.z) + (outerSide === 1 ? -Math.PI / 2 : Math.PI / 2);
    group.add(board);
  }

  // Chevron Apex Turn Signs (>>>) + Tire Stacks on high-curvature outer walls
  const chevronTex = createChevronTexture(def.theme);
  const chevronMat = new THREE.MeshBasicMaterial({ map: chevronTex });
  const tireStackRed = new THREE.MeshLambertMaterial({ color: 0xe62e2d });
  const tireStackWhite = new THREE.MeshLambertMaterial({ color: 0xf0f4f8 });
  const tireGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.48, 12);
  const chevronPostMat = new THREE.MeshStandardMaterial({ color: 0x222834, metalness: 0.6, roughness: 0.45 });

  for (let i = 10; i < SAMPLE_COUNT - 10; i += 6) {
    const s = samples[i];
    if (s.curvature < 0.22) continue;
    const prev = samples[(i - 4 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const crossY = prev.tangent.x * s.tangent.z - prev.tangent.z * s.tangent.x;
    const outerSide = crossY > 0 ? 1 : -1;

    // Chevron panel facing oncoming drivers
    const cPos = s.point.clone().addScaledVector(s.right, outerSide * (barrierOffset + 1.05));
    const chev = new THREE.Group();
    chev.position.copy(cPos);
    const lookYaw = Math.atan2(-s.tangent.x, -s.tangent.z);
    chev.rotation.y = lookYaw + outerSide * 0.22;

    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.45, 0.14), chevronMat);
    sign.position.y = 2.35;
    chev.add(sign);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), chevronPostMat);
    post.position.y = 1.1;
    chev.add(post);
    group.add(chev);

    // Every other chevron gets a red/white stacked tire barrier pack
    if (i % 12 === 0 && s.curvature > 0.28) {
      const tPos = s.point.clone().addScaledVector(s.right, outerSide * (barrierOffset - 0.62));
      for (let tier = 0; tier < 3; tier++) {
        const ring = new THREE.Mesh(tireGeo, (tier + i) % 2 === 0 ? tireStackRed : tireStackWhite);
        ring.position.set(tPos.x, tPos.y + 0.26 + tier * 0.46, tPos.z);
        ring.castShadow = true;
        group.add(ring);
      }
    }
  }

  // Race flags along the start straight
  group.add(createFlags(Array.from({ length: 8 }, (_, i) => {
    const s = samples[((Math.floor(i / 2) - 1) * 10 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const side = i % 2 === 0 ? -1 : 1;
    return { position: s.point.clone().addScaledVector(s.right, side * (barrierOffset + 3.2)), yaw: Math.atan2(s.tangent.x, s.tangent.z) + Math.PI };
  }), poleMat));

  // Trackside Race Control Tower near Start/Finish straight
  {
    const tcSample = samples[2];
    const tcPos = tcSample.point.clone().addScaledVector(tcSample.right, -(barrierOffset + 15));
    if (isClearOfTrack(tcPos.x, tcPos.z, 8)) {
      const tower = new THREE.Group();
      tower.position.copy(tcPos);
      tower.position.y = groundHeight(tcPos.x, tcPos.z);
      tower.rotation.y = Math.atan2(tcSample.tangent.x, tcSample.tangent.z);
      const concrete = new THREE.MeshStandardMaterial({ color: def.theme === 'night' ? 0x1a2234 : 0xe4e9ef, roughness: 0.58 });
      const darkGlass = new THREE.MeshPhysicalMaterial({ color: 0x0b1628, metalness: 0.9, roughness: 0.08, clearcoat: 1.0 });
      if (isNight) darkGlass.emissive.set(0x6b4a1c);
      const addPart = (w, h, d, material, x, y, z = 0) => {
        const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        part.position.set(x, y, z);
        part.castShadow = true;
        tower.add(part);
        return part;
      };
      const accent = new THREE.MeshBasicMaterial({ color: def.accent });
      addPart(8, 20, 11, concrete, 0, 8);
      for (let f = 0; f < 4; f++) addPart(8.14, 1.35, 9.6, darkGlass, 0, 2.6 + f * 3.1); // office floors
      for (const z of [-3.2, 0, 3.2]) addPart(8.3, 13, 0.35, concrete, 0, 6.6, z);
      addPart(11.5, 3.4, 13.5, darkGlass, -1.2, 17); // race control, looking out over the straight
      for (const z of [-6.7, -3.4, 0, 3.4, 6.7]) addPart(11.7, 3.4, 0.22, concrete, -1.2, 17, z);
      addPart(13.2, 0.45, 15.2, concrete, -1.2, 15.1);
      addPart(12.8, 0.8, 14.8, concrete, -1.2, 19.1);
      addPart(12.95, 0.3, 14.95, accent, -1.2, 18.6);
      addPart(0.2, 7, 0.2, concrete, 1.6, 22.5, 2.5);
      addPart(1.8, 0.16, 0.16, concrete, 1.6, 24.2, 2.5);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 2.5, 8.6),
        new THREE.MeshBasicMaterial({ map: createBillboardTexture('RACE CONTROL', def.name.toUpperCase(), '#101622', def.accent) })
      );
      board.position.set(-4.3, 21.2, 0);
      tower.add(board);
      occupied.push({ x: tcPos.x, z: tcPos.z, r: 14 });
      group.add(tower);
    }
  }

  // Braking-zone distance marker boards (150 / 100 / 50) before sharp corners
  const distMats = {
    150: new THREE.MeshBasicMaterial({ map: createDistanceBoardTexture('150') }),
    100: new THREE.MeshBasicMaterial({ map: createDistanceBoardTexture('100') }),
    50: new THREE.MeshBasicMaterial({ map: createDistanceBoardTexture('50') }),
  };
  for (let i = 20; i < SAMPLE_COUNT - 20; i += 24) {
    const s = samples[i];
    const prev = samples[(i - 8 + SAMPLE_COUNT) % SAMPLE_COUNT];
    if (s.curvature > 0.32 && prev.curvature < 0.2) {
      const crossY = prev.tangent.x * s.tangent.z - prev.tangent.z * s.tangent.x;
      const side = crossY > 0 ? 1 : -1;
      [150, 100, 50].forEach((m, idx) => {
        const bi = (i - (18 - idx * 6) + SAMPLE_COUNT) % SAMPLE_COUNT;
        const bs = samples[bi];
        const bPos = bs.point.clone().addScaledVector(bs.right, side * (barrierOffset + 1.2));
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.14), distMats[m]);
        b.position.copy(bPos);
        b.position.y += 2.2;
        b.rotation.y = Math.atan2(-bs.tangent.x, -bs.tangent.z);
        group.add(b);
      });
    }
  }

  // Blinking aviation beacons on Neon Harbor skyscrapers
  const beacons = [];

  // Overhead Japanese green/white expressway sign gantries on Rainy Tokyo
  if (def.rainy) {
    const signLabels = [
      ['SHUTO C1', 'WANGAN LINE  ▶', '#0b5d36', '#e8fff2'],
      ['TOKYO BAY', 'RAINBOW EXIT  ▲', '#0b5d36', '#e8fff2'],
      ['SHIBUYA', 'EXPRESS 300M  ▶', '#0b5d36', '#ffd24d'],
    ];
    for (let k = 0; k < 3; k++) {
      const si = Math.floor(((k + 1) / 4) * SAMPLE_COUNT) % SAMPLE_COUNT;
      const ss = samples[si];
      const hg = new THREE.Group();
      hg.position.copy(ss.point);
      hg.rotation.y = Math.atan2(ss.tangent.x, ss.tangent.z);
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8.6, 0.9), pillarMat);
      pL.position.set(-barrierOffset + 0.5, 4.3, 0);
      const pR = pL.clone();
      pR.position.x = barrierOffset - 0.5;
      const [t, sub, bg, ac] = signLabels[k];
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(barrierOffset * 1.5, 2.8, 0.5),
        new THREE.MeshBasicMaterial({ map: createBillboardTexture(t, sub, bg, ac) })
      );
      board.position.set(0, 7.6, 0);
      hg.add(pL, pR, board);
      group.add(hg);
    }
  }

  // Real 3D falling rain streak field centered dynamically around player camera on Rainy Tokyo
  let rain = null;
  if (def.rainy) {
    const DROP_COUNT = 460;
    const positions = new Float32Array(DROP_COUNT * 2 * 3);
    for (let i = 0; i < DROP_COUNT; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 44;
      const rz = (Math.random() - 0.5) * 90;
      const vi = i * 6;
      positions[vi] = rx;
      positions[vi + 1] = ry;
      positions[vi + 2] = rz;
      positions[vi + 3] = rx - 0.28;
      positions[vi + 4] = ry - 2.6;
      positions[vi + 5] = rz - 0.2;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rMat = new THREE.LineBasicMaterial({
      color: 0xc2dfff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    rain = new THREE.LineSegments(rGeo, rMat);
    rain.frustumCulled = false;
    group.add(rain);
  }

  // Distant scenery: a snowy mountain range, green coastal hills, or the city across the harbor
  const rockPBR = isAlpine ? getPBRSet('rock', 3, 3) : null;
  if (isAlpine) {
    const snow = getPBRSet('snow', 1, 1);
    const rock = getPBRSet('rock', 1, 1);
    group.add(createMountainRing({
      center, inner: 280, outer: 660, base: -14, height: 225, scale: 0.0058, seed: 5, sharpness: 1.9,
      material: createSnowMaterial(snow.map, rock.normalMap, 1.6, 1.1),
      colorAt: (color, y, slopeY) => color.setScalar(snowAmount(slopeY, THREE.MathUtils.clamp((y - 30) / 300, -0.05, 0.3))),
    }));
  } else if (isDay) {
    const seaAngle = Math.atan2(def.sea.y, def.sea.x);
    const forest = new THREE.Color('#2f5f2a');
    const meadow = new THREE.Color('#6f9440');
    const cliff = new THREE.Color('#8d8468');
    group.add(createMountainRing({
      center, inner: 290, outer: 620, base: def.waterY - 3, height: 96, scale: 0.0062, seed: 8, sharpness: 1.5,
      mask: (a) => 1 - THREE.MathUtils.smoothstep(Math.cos(a - seaAngle), -0.2, 0.3),
      material: createHillMaterial(),
      colorAt: (color, y, slopeY, n) => {
        color.lerpColors(forest, meadow, THREE.MathUtils.smoothstep(n, 0.35, 0.75));
        color.lerp(cliff, THREE.MathUtils.smoothstep(0.68 - slopeY, 0, 0.2));
      },
    }));
    group.add(createBalloonsAndBoats({ ...def, center }, def.sea));
  }

  // Real photorealistic branching trees, coastal palms & snow-dusted alpine pines!
  const treeFactory = def.theme !== 'night' ? createTreeFactory(getPBRSet('bark', 1, 3), def.theme) : null;
  const windowTexA = def.theme === 'night' ? createBuildingWindowTexture('#00f0ff') : null;
  const windowTexB = def.theme === 'night' ? createBuildingWindowTexture('#ff2fa8') : null;

  // Scenery shares materials so it can be merged into a handful of draw calls
  const makeTowerMat = (tex) => new THREE.MeshLambertMaterial({
    map: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex,
    emissiveIntensity: 0.72,
  });
  const towerMatA = isNight ? lights.equalizer(makeTowerMat(windowTexA)) : null;
  const towerMatB = isNight ? lights.equalizer(makeTowerMat(windowTexB)) : null;
  const containerTex = isNight ? createContainerTexture() : null;
  const containerMats = isNight
    ? [0xc9382b, 0x1b6ca8, 0xd89e1a, 0x2f8f62, 0xb8bec9].map((color) => new THREE.MeshLambertMaterial({ map: containerTex, color }))
    : [];
  const neon = isNight ? createNeonSigns(def) : null;
  if (neon) lights.signs(neon.material);
  const signHalos = [];
  const stripeMatA = isNight ? lights.color(new THREE.MeshBasicMaterial({ color: 0x00f0ff })) : null;
  const stripeMatB = isNight ? lights.color(new THREE.MeshBasicMaterial({ color: 0xff2fa8 })) : null;
  const antennaMat = isNight ? new THREE.MeshStandardMaterial({ color: 0x3b455a, metalness: 0.7 }) : null;
  const beaconMat = isNight ? new THREE.MeshBasicMaterial({ color: 0xff2828 }) : null;
  if (beaconMat) beacons.push(beaconMat); // all beacons blink in sync
  const boulderMat = isAlpine
    ? new THREE.MeshLambertMaterial({ map: rockPBR.map, normalMap: rockPBR.normalMap, vertexColors: true })
    : null;

  const buildHouse = isDay ? createHouseKit() : null;

  const propTarget = isNight ? 96 : isAlpine ? 210 : 170;
  let placed = 0;
  let attempts = 0;
  while (placed < propTarget && attempts < 2400) {
    attempts++;
    const si = Math.floor(rand() * SAMPLE_COUNT);
    const s = samples[si];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = barrierOffset + 10 + rand() * 150;
    const px = s.point.x + s.right.x * side * dist;
    const pz = s.point.z + s.right.z * side * dist;

    if (!isClearOfTrack(px, pz, 8.5)) continue;

    if (occupied.some((o) => (px - o.x) ** 2 + (pz - o.z) ** 2 < o.r * o.r)) continue;

    const py = groundHeight(px, pz) - 0.15;
    if (def.sea && py < def.waterY + (isNight ? 1.6 : 1.1)) continue; // no props in the sea

    if (def.theme === 'night') {
      // Buildings line up with the street, so their blade signs face the oncoming drivers
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      if (rand() > 0.35) {
        const w = 9 + rand() * 14;
        const d = 9 + rand() * 14;
        const h = 26 + rand() * 82;
        const reach = Math.hypot(w, d) * 0.5;
        if (!isClearOfTrack(px, pz, reach + 2)) continue;
        const useA = rand() > 0.5;
        const bldg = new THREE.Mesh(lights.band(new THREE.BoxGeometry(w, h, d), (placed * 5) % BANDS), useA ? towerMatA : towerMatB);
        bldg.position.set(px, py + h * 0.5 - 1.5, pz);
        bldg.rotation.y = yaw;
        group.add(bldg);
        occupied.push({ x: px, z: pz, r: reach + 4 });

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.8, d + 0.3), useA ? stripeMatA : stripeMatB);
        stripe.position.set(px, py + h - 3.2, pz);
        stripe.rotation.y = yaw;
        group.add(stripe);

        const signIndex = Math.floor(rand() * neon.colors.length);
        const signH = Math.min(18, h * 0.42);
        const sign = neon.build(signIndex, signH / 4, signH);
        const out = -side * (w * 0.5 + signH / 8 + 0.4); // on the wall that faces the road
        sign.position.set(px + s.right.x * out, py + h * 0.2 + signH * 0.5 + 3, pz + s.right.z * out);
        sign.rotation.y = yaw;
        group.add(sign);
        signHalos.push({ position: sign.position.clone(), color: neon.colors[signIndex], strength: 0.3 });

        if (h > 58) {
          const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 12, 5), antennaMat);
          ant.position.set(px, py + h + 4.5, pz);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), beaconMat);
          beacon.position.set(px, py + h + 10.6, pz);
          group.add(ant, beacon);
        }
      } else {
        // Stacked shipping containers
        const cols = 2 + Math.floor(rand() * 2);
        const rows = 1 + Math.floor(rand() * 3);
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < rows; r++) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3, 12.6), containerMats[Math.floor(rand() * containerMats.length)]);
            if (r > 0 && r === rows - 1 && rand() < 0.35) continue;
            const off = (c - (cols - 1) / 2) * 3.15;
            box.position.set(px + s.right.x * off, py + 1.6 + r * 3.02, pz + s.right.z * off);
            box.rotation.y = yaw + (rand() - 0.5) * 0.03;
            group.add(box);
          }
        }
        occupied.push({ x: px, z: pz, r: 9 });
      }
    } else if (def.theme === 'alpine' && rand() > 0.72) {
      // Photorealistic rock boulder (Poly Haven rock PBR!)
      const r = 2 + Math.pow(rand(), 1.8) * 6;
      if (!isClearOfTrack(px, pz, r + 5)) continue;
      const rock = new THREE.Mesh(createBoulderGeometry(r, rand), boulderMat);
      rock.position.set(px, py + r * 0.15, pz);
      rock.rotation.y = rand() * Math.PI * 2;
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
    } else if (def.theme === 'day' && rand() > 0.56) {
      // Real curved Coastal Palm Tree with 11 feathered alpha-cutout fronds!
      const palm = treeFactory.buildPalmTree(0.95 + rand() * 0.65, rand);
      palm.position.set(px, py, pz);
      group.add(palm);
    } else if (def.theme === 'alpine') {
      // Real snow-dusted Alpine Spruce with 9 tiered alpha-cutout pine bough whorls!
      const pine = treeFactory.buildPineTree(0.9 + rand() * 0.9, rand);
      pine.position.set(px, py, pz);
      group.add(pine);
    } else {
      // Real branching Broadleaf Oak / Mediterranean tree with layered leaf-cluster cards!
      const tree = treeFactory.buildBroadleafTree(0.9 + rand() * 0.75, rand);
      tree.position.set(px, py, pz);
      group.add(tree);
    }
    placed++;
  }

  if (isDay) {
    // White villas with terracotta roofs, scattered over the slopes behind the circuit
    for (let i = 0, built = 0; i < 700 && built < 46; i++) {
      const a = rand() * Math.PI * 2;
      const r = 60 + rand() * 270;
      const x = center.x + Math.cos(a) * r;
      const z = center.z + Math.sin(a) * r;
      const y = groundHeight(x, z);
      if (y < def.waterY + 4 || !isClearOfTrack(x, z, 24)) continue;
      if (occupied.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + 9) ** 2)) continue;
      const house = buildHouse(rand);
      house.position.set(x, y, z);
      house.rotation.y = Math.atan2(center.x - x, center.z - z) + (rand() - 0.5) * 0.8;
      group.add(house);
      occupied.push({ x, z, r: 9 });
      built++;
    }
  }

  // Thousands of small static props -> a few dozen merged meshes
  batchStaticGroup(group, { dynamic: [sky, marshal.root] });

  if (!isNight) {
    group.add(createGrass({
      samples,
      startOffset: barrierOffset,
      groundHeight,
      isClear: isClearOfTrack,
      count: isDay ? 11000 : 900,
      colors: isDay ? ['#6aa53a', '#86b946', '#b0b956', '#5c9834'] : ['#d6cba4', '#c2bb9c', '#e6e2d2'],
      minY: isDay ? def.waterY + 3 : -Infinity,
      rand,
    }));
  }
  for (const [points, size] of [[halos, 9], [signHalos, 34]]) {
    if (!points.length) continue;
    const glow = createHalos(points, size);
    lights.color(glow.material, 0.7, 1.9);
    group.add(glow);
  }

  const storm = def.rainy ? new Storm(group, { sky: sky.userData.uniforms, lamp: hemi, rain }) : null;

  if (wet) {
    showInRoad(group);
    // The ground itself is not in the picture
    const ground = new Set([roadMat, shoulderMat, curbMat, terrainMat, gridMat, checker.material, rain.material, ...poolMats.values()]);
    group.traverse((obj) => { if (ground.has(obj.material) || obj.name === 'water') obj.layers.disable(MIRRORED); });
    if (LITE) crowd.group.traverse((obj) => obj.layers.disable(MIRRORED));
  }

  // Fast spatial query helper
  function query(x, z, hintIndex = null) {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== null && hintIndex >= 0 && hintIndex < SAMPLE_COUNT) {
      for (let off = -28; off <= 28; off++) {
        const idx = (hintIndex + off + SAMPLE_COUNT) % SAMPLE_COUNT;
        const p = samples[idx].point;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      // If unexpectedly far from local window, do full scan
      if (bestDistSq > 48 * 48) {
        for (let idx = 0; idx < SAMPLE_COUNT; idx++) {
          const p = samples[idx].point;
          const dx = x - p.x;
          const dz = z - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      }
    } else {
      for (let idx = 0; idx < SAMPLE_COUNT; idx++) {
        const p = samples[idx].point;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    const s = samples[bestIdx];
    const relX = x - s.point.x;
    const relZ = z - s.point.z;
    const lateral = relX * s.right.x + relZ * s.right.z;
    const along = relX * s.tangent.x + relZ * s.tangent.z;

    // Smooth elevation interpolation with neighboring sample
    const nextIdx = along >= 0
      ? (bestIdx + 1) % SAMPLE_COUNT
      : (bestIdx - 1 + SAMPLE_COUNT) % SAMPLE_COUNT;
    const segLen = Math.max(0.01, s.point.distanceTo(samples[nextIdx].point));
    const frac = THREE.MathUtils.clamp(Math.abs(along) / segLen, 0, 1);
    const elevation = THREE.MathUtils.lerp(s.point.y, samples[nextIdx].point.y, frac);

    return {
      index: bestIdx,
      t: s.t,
      point: s.point,
      tangent: s.tangent,
      right: s.right,
      up: s.up,
      lateral,
      absLateral: Math.abs(lateral),
      elevation,
      curvature: s.curvature,
    };
  }

  function getStartSlot(slotIndex) {
    // 2x2 grid behind start line (slot 0 = front-left, 3 = player back-right or configurable)
    const row = Math.floor(slotIndex / 2);
    const col = slotIndex % 2 === 0 ? -1 : 1;
    const distBack = 10 + row * 9.5;
    const idx = (SAMPLE_COUNT - Math.round((distBack / totalLength) * SAMPLE_COUNT)) % SAMPLE_COUNT;
    const s = samples[idx];
    const pos = s.point.clone().addScaledVector(s.right, col * 3.8);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    return { index: idx, position: pos, yaw, sample: s };
  }

  // Free everything this track put on the GPU (assets cached for reuse are marked as shared)
  function dispose() {
    if (treeFactory) treeFactory.dispose();
    if (depthMap) depthMap.dispose();
    if (lights) lights.dispose();
    if (wet) wet.dispose();
    sun.dispose();
    group.traverse((obj) => {
      if (obj.isSkinnedMesh) obj.skeleton.dispose(); // every track has its own copy of the bones
      if (obj.userData.sharedAsset) return;
      if (obj.isInstancedMesh) obj.dispose();
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          for (const key in m) {
            const tex = m[key];
            if (tex && tex.isTexture && !tex.userData.shared) tex.dispose();
          }
          m.dispose();
        });
      }
    });
  }

  return {
    def,
    group,
    samples,
    totalLength,
    roadHalf,
    barrierOffset,
    gantryLights,
    sun,
    marshal,
    rain,
    setCheer: crowd.setCheer,
    beacons,
    updateLamps,
    lights,
    wet,
    storm,
    query,
    getStartSlot,
    dispose,
  };
}
