import * as THREE from 'three';
import { getPBRSet } from './assets.js';
import { batchStaticGroup } from './batching.js';
import { createTreeFactory } from './foliage.js';
import { createRaceMarshal } from './marshal.js';
import {
  createAsphaltPBR,
  createBarrierPBR,
  createBillboardTexture,
  createBuildingWindowTexture,
  createCheckerTexture,
  createChevronTexture,
  createCurbTexture,
  createDistanceBoardTexture,
  createGroundPBR,
  createSkyDome,
  createWaterBumpTexture,
} from './textures.js';

export const TRACK_DEFS = [
  {
    id: 'suncoast',
    name: 'Suncoast GP',
    tag: 'FAST COASTAL',
    lengthLabel: '1.8 KM',
    accent: '#ff8a00',
    theme: 'day',
    roadWidth: 18,
    shoulderWidth: 5.5,
    skyTop: '#1d5ea8',
    skyHorizon: '#f8be86',
    skyBottom: '#d7a274',
    fogColor: '#efc499',
    fogDensity: 0.00145,
    sunPos: new THREE.Vector3(160, 120, -240),
    sunColor: '#fff1cc',
    hemiSky: 0xffe4c2,
    hemiGround: 0x45633c,
    ambientInt: 0.55,
    sunInt: 2.25,
    groundBase: '#4c7c3f',
    groundAlt: '#6b9a4b',
    curbA: '#e02a27',
    curbB: '#f7f7f7',
    waterY: -5.5,
    waterColor: '#17759c',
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
    theme: 'alpine',
    roadWidth: 16.5,
    shoulderWidth: 5.0,
    skyTop: '#1a2744',
    skyHorizon: '#8ca9c9',
    skyBottom: '#5e738c',
    fogColor: '#8fa9c4',
    fogDensity: 0.0016,
    sunPos: new THREE.Vector3(-180, 130, -160),
    sunColor: '#e8f3ff',
    hemiSky: 0xc2d8f0,
    hemiGround: 0x4b5563,
    ambientInt: 0.58,
    sunInt: 2.0,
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
    theme: 'night',
    roadWidth: 17.5,
    shoulderWidth: 4.5,
    skyTop: '#060a18',
    skyHorizon: '#1f2349',
    skyBottom: '#0b0f22',
    fogColor: '#121833',
    fogDensity: 0.0019,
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
    waterColor: '#0b223d',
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
    theme: 'night',
    rainy: true,
    roadWidth: 18.5,
    shoulderWidth: 4.0,
    skyTop: '#050814',
    skyHorizon: '#2a1c42',
    skyBottom: '#0b0e1e',
    fogColor: '#1a1e38',
    fogDensity: 0.0024,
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
    waterColor: '#091529',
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

function makeWallGeometry(samples, offset, height, thickness) {
  const n = samples.length;
  const sideSign = offset >= 0 ? 1 : -1;
  const positions = [];
  const uvs = [];
  const indices = [];

  const innerOff = offset;
  const outerOff = offset + sideSign * thickness;

  const pushQuad = (a, b, c, d, u0, u1, v0, v1) => {
    const base = positions.length / 3;
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  let dist = 0;
  for (let i = 0; i < n; i++) {
    const s0 = samples[i];
    const s1 = samples[(i + 1) % n];
    const segLen = s0.point.distanceTo(s1.point);
    const v0 = dist * 0.1;
    const v1 = (dist + segLen) * 0.1;
    dist += segLen;

    const iB0 = s0.point.clone().addScaledVector(s0.right, innerOff);
    const iT0 = iB0.clone(); iT0.y += height;
    const oB0 = s0.point.clone().addScaledVector(s0.right, outerOff);
    const oT0 = oB0.clone(); oT0.y += height;

    const iB1 = s1.point.clone().addScaledVector(s1.right, innerOff);
    const iT1 = iB1.clone(); iT1.y += height;
    const oB1 = s1.point.clone().addScaledVector(s1.right, outerOff);
    const oT1 = oB1.clone(); oT1.y += height;

    // Inner facing side
    if (sideSign > 0) {
      pushQuad(iB0, iT0, iT1, iB1, 0, 1, v0, v1);
      pushQuad(iT0, oT0, oT1, iT1, 0, 1, v0, v1);
      pushQuad(oB0, oB1, oT1, oT0, 0, 1, v0, v1);
    } else {
      pushQuad(iB0, iB1, iT1, iT0, 0, 1, v0, v1);
      pushQuad(oT0, iT0, iT1, oT1, 0, 1, v0, v1);
      pushQuad(oB0, oT0, oT1, oB1, 0, 1, v0, v1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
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

  // Sky dome (with clouds on day/alpine and stars on night)
  const sky = createSkyDome(def.skyTop, def.skyHorizon, def.skyBottom, def.sunPos, def.sunColor, def.theme);
  group.add(sky);

  // Lights (sun shadow frustum follows player car in main.js for razor-sharp shadows everywhere)
  const hemi = new THREE.HemisphereLight(def.hemiSky, def.hemiGround, def.ambientInt);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(def.sunColor, def.sunInt);
  sun.position.copy(def.sunPos);
  sun.castShadow = true;
  const isMobileShadow = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const sSize = isMobileShadow ? 512 : 1024;
  sun.shadow.mapSize.set(sSize, sSize);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  const sBound = 85;
  sun.shadow.camera.left = -sBound;
  sun.shadow.camera.right = sBound;
  sun.shadow.camera.top = sBound;
  sun.shadow.camera.bottom = -sBound;
  sun.shadow.bias = -0.00045;
  group.add(sun);
  group.add(sun.target);

  // Terrain mesh sculpted smoothly around track elevation
  const terrainSize = 900;
  const terrainSegs = 90;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const tPos = terrainGeo.attributes.position;
  for (let vi = 0; vi < tPos.count; vi++) {
    const vx = tPos.getX(vi);
    const vz = tPos.getZ(vi);

    let minDistSq = Infinity;
    let nearestY = 0;
    for (let si = 0; si < SAMPLE_COUNT; si += 2) {
      const p = samples[si].point;
      const dx = vx - p.x;
      const dz = vz - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearestY = p.y;
      }
    }
    const minDist = Math.sqrt(minDistSq);
    const corridor = barrierOffset + 12;
    let y = nearestY - 0.35;

    if (minDist > corridor) {
      const blend = Math.min(1, (minDist - corridor) / 70);
      const smooth = blend * blend * (3 - 2 * blend);
      const wave =
        Math.sin(vx * 0.017) * Math.cos(vz * 0.017) * (def.theme === 'alpine' ? 28 : def.theme === 'night' ? 1.5 : 8) +
        Math.sin(vx * 0.008 + 1.2) * (def.theme === 'alpine' ? 35 : def.theme === 'night' ? 0 : 12);
      const outerDrop = def.theme === 'day' && vz < -210 ? -8 : def.theme === 'night' ? -2.2 : 0;
      const targetY = (def.theme === 'alpine' ? Math.max(-4, wave + 10) : wave - 2) + outerDrop;
      y = THREE.MathUtils.lerp(nearestY - 0.35, targetY, smooth);
    }

    tPos.setY(vi, y);
  }
  terrainGeo.computeVertexNormals();

  // Real Poly Haven Photographic Terrain PBR (grass on Suncoast, rocky scree on Alpine, urban concrete on Night)
  let terrainMat;
  if (def.theme === 'day') {
    const grass = getPBRSet('grass', 38, 38);
    terrainMat = new THREE.MeshStandardMaterial({
      map: grass.map,
      normalMap: grass.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: grass.roughnessMap,
      roughness: 0.96,
      metalness: 0.0,
    });
  } else if (def.theme === 'alpine') {
    const rock = getPBRSet('rock', 34, 34);
    terrainMat = new THREE.MeshStandardMaterial({
      map: rock.map,
      normalMap: rock.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: rock.roughnessMap,
      roughness: 0.94,
      metalness: 0.02,
      color: 0xbec9d4,
    });
  } else {
    const groundPBR = createGroundPBR(def.groundBase, def.groundAlt, def.groundGrid);
    terrainMat = new THREE.MeshStandardMaterial({
      map: groundPBR.map,
      bumpMap: groundPBR.bumpMap,
      bumpScale: 0.15,
      roughness: 0.72,
      metalness: 0.22,
    });
  }
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Animated shimmering Ocean / Harbor Water
  let waterBump = null;
  if (def.waterY !== null && def.waterY !== undefined) {
    waterBump = createWaterBumpTexture();
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(2000, 2000),
      new THREE.MeshPhysicalMaterial({
        color: def.waterColor,
        bumpMap: waterBump,
        bumpScale: 0.35,
        roughness: 0.14,
        metalness: 0.65,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.5,
        transparent: true,
        opacity: 0.92,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = def.waterY;
    group.add(water);
  }

  // Ultra-HD Asphalt Road Ribbon (crisp lane markings + REAL Poly Haven photographic normal & roughness maps!)
  const asphaltPBR = createAsphaltPBR(def.theme);
  const realAsphalt = getPBRSet('asphalt', 1, 1);
  const roadGeo = makeRibbonGeometry(samples, -roadHalf, roadHalf, 0.04, 1, 0.048);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltPBR.map,
    normalMap: realAsphalt.normalMap,
    normalScale: new THREE.Vector2(def.rainy ? 0.65 : 1.15, def.rainy ? 0.65 : 1.15),
    roughnessMap: realAsphalt.roughnessMap,
    roughness: def.rainy ? 0.24 : def.theme === 'night' ? 0.56 : 0.88,
    metalness: def.rainy ? 0.42 : def.theme === 'night' ? 0.24 : 0.06,
    envMapIntensity: def.rainy ? 2.1 : def.theme === 'night' ? 1.45 : 0.85,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Gravel/Asphalt Runoff Shoulder Ribbon (clean vertical separation stops Z-fighting!)
  const shoulderGeo = makeRibbonGeometry(samples, -barrierOffset, barrierOffset, -0.05, 1, 0.08);
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: def.theme === 'night' ? 0x1e2536 : def.theme === 'alpine' ? 0x6f7782 : 0xc7b48b,
    roughness: 0.95,
  });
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
  const curbL = new THREE.Mesh(makeRibbonGeometry(samples, -roadHalf - 1.35, -roadHalf + 0.05, 0.125, 1, 0.11), curbMat);
  const curbR = new THREE.Mesh(makeRibbonGeometry(samples, roadHalf - 0.05, roadHalf + 1.35, 0.125, 1, 0.11), curbMat);
  curbL.receiveShadow = true;
  curbR.receiveShadow = true;
  group.add(curbL, curbR);

  // Corrugated galvanized Armco Guardrail Barriers (diffuse + bump!)
  const barrierPBR = createBarrierPBR(def.theme);
  const barrierMat = new THREE.MeshStandardMaterial({
    map: barrierPBR.map,
    bumpMap: barrierPBR.bumpMap,
    bumpScale: 0.22,
    roughness: 0.36,
    metalness: 0.55,
  });
  const wallL = new THREE.Mesh(makeWallGeometry(samples, -barrierOffset, 1.4, 0.58), barrierMat);
  const wallR = new THREE.Mesh(makeWallGeometry(samples, barrierOffset, 1.4, 0.58), barrierMat);
  wallL.castShadow = true;
  wallR.castShadow = true;
  wallL.receiveShadow = true;
  wallR.receiveShadow = true;
  group.add(wallL, wallR);

  // Glowing top trim rail on barriers
  const railMat = new THREE.MeshBasicMaterial({
    color: def.theme === 'night' ? 0x00f0ff : 0xff3b30,
  });
  const railL = new THREE.Mesh(makeRibbonGeometry(samples, -barrierOffset - 0.55, -barrierOffset, 1.38, 1, 0.05), railMat);
  const railR = new THREE.Mesh(makeRibbonGeometry(samples, barrierOffset, barrierOffset + 0.55, 1.38, 1, 0.05), railMat);
  group.add(railL, railR);

  // Start / Finish checkered strip
  const s0 = samples[0];
  const checker = new THREE.Mesh(
    new THREE.PlaneGeometry(def.roadWidth, 4.2),
    new THREE.MeshBasicMaterial({ map: createCheckerTexture(), polygonOffset: true, polygonOffsetFactor: -2 })
  );
  checker.position.copy(s0.point);
  checker.position.y += 0.145;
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

  // Female Race Starter Flag Marshal positioned visibly right beside the Start/Finish line!
  const marshal = createRaceMarshal(def.theme === 'night' ? 0x00d4ff : 0xff2d20);
  const marshalPos = s0.point.clone().addScaledVector(s0.right, barrierOffset - 2.35).addScaledVector(s0.tangent, -1.6);
  marshal.root.position.copy(marshalPos);
  // Angle toward approaching drivers & starting grid so her checkered flag reads clearly on countdown & finish!
  marshal.root.rotation.y = startYaw + Math.PI * 0.72;
  group.add(marshal.root);

  const bannerTex = createBillboardTexture('APEX GT', def.name.toUpperCase(), '#101622', def.accent);
  const cross = new THREE.Mesh(
    new THREE.BoxGeometry(barrierOffset * 2 + 1.2, 2.8, 1.6),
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
  for (let i = 0; i < 3; i++) {
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x262933 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), bulbMat);
    bulb.position.set((i - 1) * 2.2, 7.0, 0.95);
    gantry.add(bulb);
    const bulbBack = bulb.clone();
    bulbBack.position.z = -0.95;
    gantry.add(bulbBack);
    gantryLights.push(bulbMat);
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

  const rand = seededRandom(def.id === 'suncoast' ? 101 : def.id === 'alpine' ? 202 : 303);

  // Grandstands near start/finish straight
  const standGroup = new THREE.Group();
  const standBody = new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.4 });
  const seatMats = [0xff3b30, 0x00a8ff, 0xffd000, 0xffffff].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  for (let side of [-1, 1]) {
    const sIdx = side === 1 ? 10 : SAMPLE_COUNT - 16;
    const st = samples[sIdx];
    const pos = st.point.clone().addScaledVector(st.right, side * (barrierOffset + 13));
    if (!isClearOfTrack(pos.x, pos.z, 9)) continue;

    const gs = new THREE.Group();
    gs.position.copy(pos);
    gs.position.y -= 0.4;
    gs.rotation.y = Math.atan2(st.tangent.x, st.tangent.z) + (side === 1 ? -Math.PI / 2 : Math.PI / 2);

    const base = new THREE.Mesh(new THREE.BoxGeometry(28, 7.5, 9), standBody);
    base.position.y = 3.75;
    base.castShadow = true;
    gs.add(base);

    for (let r = 0; r < 4; r++) {
      const rowMesh = new THREE.Mesh(new THREE.BoxGeometry(26, 0.9, 1.5), seatMats[r]);
      rowMesh.position.set(0, 1.6 + r * 1.4, -3.2 + r * 1.8);
      gs.add(rowMesh);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(30, 0.7, 11.5), roofMat);
    roof.position.set(0, 9.6, 0.6);
    roof.rotation.x = 0.08;
    roof.castShadow = true;
    gs.add(roof);

    standGroup.add(gs);
  }
  group.add(standGroup);

  // Overhead trackside light poles (glowing especially on Neon Harbor)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, metalness: 0.6, roughness: 0.4 });
  const lampColor = def.theme === 'night' ? 0x8ef7ff : 0xfff5da;
  const lampMat = new THREE.MeshBasicMaterial({ color: lampColor });
  const lamps = []; // positions of the glowing night lamps, lit by a small pool of real lights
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

    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 0.22), poleMat);
    arm.position.set(-side * 1.5, 8.7, 0);
    pole.add(arm);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.2, 0.55), lampMat);
    bulb.position.set(-side * 2.5, 8.55, 0);
    pole.add(bulb);

    group.add(pole);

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
      light.intensity = 12 * (next ? Math.min(1, (limit - lamp.dist) / (limit * 0.25)) : 1);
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
  const tireStackRed = new THREE.MeshStandardMaterial({ color: 0xe62e2d, roughness: 0.85 });
  const tireStackWhite = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.85 });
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

  // Fluttering race flags along Start/Finish straight
  const flagColors = [0xff3b30, 0x00d4ff, 0xffc400, 0xffffff];
  const flags = [];
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const sIdx = ((Math.floor(i / 2) - 1) * 10 + SAMPLE_COUNT) % SAMPLE_COUNT;
    const fs = samples[sIdx];
    const base = fs.point.clone().addScaledVector(fs.right, side * (barrierOffset + 3.2));
    const fg = new THREE.Group();
    fg.position.copy(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 8.2, 6), poleMat);
    pole.position.y = 4.1;
    fg.add(pole);
    const flagMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.15, 4, 1),
      new THREE.MeshBasicMaterial({ color: flagColors[i % flagColors.length], side: THREE.DoubleSide })
    );
    flagMesh.position.set(1.3, 7.5, 0);
    fg.add(flagMesh);
    fg.rotation.y = Math.atan2(fs.tangent.x, fs.tangent.z);
    flags.push(flagMesh);
    group.add(fg);
  }

  // Trackside Race Control Tower near Start/Finish straight
  {
    const tcSample = samples[2];
    const tcPos = tcSample.point.clone().addScaledVector(tcSample.right, -(barrierOffset + 15));
    if (isClearOfTrack(tcPos.x, tcPos.z, 8)) {
      const tower = new THREE.Group();
      tower.position.copy(tcPos);
      tower.position.y -= 0.5;
      tower.rotation.y = Math.atan2(tcSample.tangent.x, tcSample.tangent.z);
      const concrete = new THREE.MeshStandardMaterial({ color: def.theme === 'night' ? 0x1a2234 : 0xe4e9ef, roughness: 0.58 });
      const darkGlass = new THREE.MeshPhysicalMaterial({ color: 0x0b1628, metalness: 0.9, roughness: 0.08, clearcoat: 1.0 });
      const core = new THREE.Mesh(new THREE.BoxGeometry(8, 18, 11), concrete);
      core.position.y = 9;
      core.castShadow = true;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.2, 13.5), darkGlass);
      deck.position.set(1.2, 17, 0);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.9, 14.2), concrete);
      cap.position.set(1.2, 19.6, 0);
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(12.4, 0.38, 14.4),
        new THREE.MeshBasicMaterial({ color: def.accent })
      );
      strip.position.set(1.2, 14.9, 0);
      tower.add(core, deck, cap, strip);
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

  // Distant realistic snow-capped mountain ring on Alpine Hairpins (real rock + snow PBR!)
  const rockPBR = def.theme === 'alpine' ? getPBRSet('rock', 3, 3) : null;
  const snowPBR = def.theme === 'alpine' ? getPBRSet('snow', 2, 2) : null;
  if (def.theme === 'alpine') {
    const rockMat = new THREE.MeshStandardMaterial({
      map: rockPBR.map,
      normalMap: rockPBR.normalMap,
      roughnessMap: rockPBR.roughnessMap,
      roughness: 0.96,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      map: snowPBR.map,
      normalMap: snowPBR.normalMap,
      roughnessMap: snowPBR.roughnessMap,
      roughness: 0.72,
    });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = 360 + (i % 3) * 48;
      const h = 105 + (i % 4) * 38;
      const r = 74 + (i % 3) * 26;
      const mtn = new THREE.Group();
      mtn.position.set(Math.cos(ang) * dist, -14, Math.sin(ang) * dist);
      const base = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), rockMat);
      base.position.y = h * 0.5;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.44, h * 0.42, 9), snowMat);
      cap.position.y = h * 0.80;
      mtn.add(base, cap);
      group.add(mtn);
    }
  }

  // Real photorealistic branching trees, coastal palms & snow-dusted alpine pines!
  const treeFactory = def.theme !== 'night' ? createTreeFactory(getPBRSet('bark', 1, 3), def.theme) : null;
  const windowTexA = def.theme === 'night' ? createBuildingWindowTexture('#00f0ff') : null;
  const windowTexB = def.theme === 'night' ? createBuildingWindowTexture('#ff2fa8') : null;

  // Scenery shares materials so it can be merged into a handful of draw calls
  const isNight = def.theme === 'night';
  const makeTowerMat = (tex) => new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex,
    emissiveIntensity: 0.72,
    roughness: 0.45,
    metalness: 0.5,
  });
  const towerMatA = isNight ? makeTowerMat(windowTexA) : null;
  const towerMatB = isNight ? makeTowerMat(windowTexB) : null;
  const containerMats = isNight
    ? [0xc9382b, 0x1b6ca8, 0xd89e1a].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.35 }))
    : [];
  const stripeMatA = isNight ? new THREE.MeshBasicMaterial({ color: 0x00f0ff }) : null;
  const stripeMatB = isNight ? new THREE.MeshBasicMaterial({ color: 0xff2fa8 }) : null;
  const antennaMat = isNight ? new THREE.MeshStandardMaterial({ color: 0x3b455a, metalness: 0.7 }) : null;
  const beaconMat = isNight ? new THREE.MeshBasicMaterial({ color: 0xff2828 }) : null;
  if (beaconMat) beacons.push(beaconMat); // all beacons blink in sync
  const boulderMat = def.theme === 'alpine'
    ? new THREE.MeshStandardMaterial({
        map: rockPBR.map,
        normalMap: rockPBR.normalMap,
        roughnessMap: rockPBR.roughnessMap,
        roughness: 0.94,
      })
    : null;

  const propTarget = def.theme === 'night' ? 80 : 145;
  let placed = 0;
  let attempts = 0;
  while (placed < propTarget && attempts < 1600) {
    attempts++;
    const si = Math.floor(rand() * SAMPLE_COUNT);
    const s = samples[si];
    const side = rand() > 0.5 ? 1 : -1;
    const dist = barrierOffset + 10 + rand() * 150;
    const px = s.point.x + s.right.x * side * dist;
    const pz = s.point.z + s.right.z * side * dist;

    if (!isClearOfTrack(px, pz, 8.5)) continue;

    // Approximate terrain height match
    const py = s.point.y - 0.5;

    if (def.theme === 'night') {
      // Window-lit skyscraper or colorful shipping container
      const isTower = rand() > 0.35;
      const w = isTower ? 9 + rand() * 14 : 6 + rand() * 8;
      const d = isTower ? 9 + rand() * 14 : 12 + rand() * 10;
      const h = isTower ? 26 + rand() * 82 : 5 + rand() * 8;
      const useA = rand() > 0.5;
      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        isTower ? (useA ? towerMatA : towerMatB) : containerMats[Math.floor(rand() * 3)]
      );
      bldg.position.set(px, py + h * 0.5 - 1.5, pz);
      bldg.rotation.y = rand() * Math.PI;
      group.add(bldg);

      if (isTower) {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.3, 0.8, d + 0.3),
          useA ? stripeMatA : stripeMatB
        );
        stripe.position.set(px, py + h - 3.2, pz);
        stripe.rotation.y = bldg.rotation.y;
        group.add(stripe);

        if (h > 58) {
          const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 12, 5), antennaMat);
          ant.position.set(px, py + h + 4.5, pz);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), beaconMat);
          beacon.position.set(px, py + h + 10.6, pz);
          group.add(ant, beacon);
        }
      }
    } else if (def.theme === 'alpine' && rand() > 0.72) {
      // Photorealistic rock boulder (Poly Haven rock PBR!)
      const r = 3.2 + rand() * 8.5;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), boulderMat);
      rock.position.set(px, py + r * 0.36, pz);
      rock.scale.set(1.15, 0.78 + rand() * 0.8, 1.0);
      rock.rotation.set(rand(), rand(), rand());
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

  // Thousands of small static props -> a few dozen merged meshes
  batchStaticGroup(group, { dynamic: [sky, marshal.root, ...flags] });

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
    sun.dispose();
    group.traverse((obj) => {
      if (obj.userData.sharedAsset) return;
      if (obj.geometry && !obj.isSprite) obj.geometry.dispose();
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
    flags,
    marshal,
    waterBump,
    rain,
    clouds: sky.userData.clouds || null,
    beacons,
    updateLamps,
    query,
    getStartSlot,
    dispose,
  };
}
