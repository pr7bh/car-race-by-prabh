import * as THREE from 'three';
import { createContactShadowTexture, createHeadlightConeTexture } from './textures.js';

let sharedShadowTex = null;
let sharedHeadlightTex = null;

// Distinct realistic civilian vehicle archetypes with varied dimensions, palettes, and cruising speeds
export const TRAFFIC_TYPES = [
  {
    id: 'sedan',
    label: 'Sedan',
    width: 1.92,
    length: 4.5,
    radius: 1.6,
    baseSpeed: 29,
    colors: [0xdbe1e8, 0x24344d, 0x8b1e24, 0x454d59, 0x2a313a, 0xe8e6df],
  },
  {
    id: 'hatch',
    label: 'Hatchback',
    width: 1.84,
    length: 3.9,
    radius: 1.45,
    baseSpeed: 31,
    colors: [0xf0b800, 0x178ca4, 0xd94b3b, 0x5d6775, 0xf2f4f7, 0x2a8c56],
  },
  {
    id: 'suv',
    label: 'SUV',
    width: 2.08,
    length: 4.85,
    radius: 1.75,
    baseSpeed: 27,
    colors: [0x1c3a2f, 0x192338, 0xb8a88d, 0x1b1d24, 0x6e7580, 0x5c2329],
  },
  {
    id: 'pickup',
    label: 'Pickup Truck',
    width: 2.12,
    length: 5.35,
    radius: 1.85,
    baseSpeed: 24,
    colors: [0xa62c22, 0x2d5378, 0xebeef2, 0x5c4a38, 0x3a404a],
  },
  {
    id: 'van',
    label: 'Cargo Van',
    width: 2.14,
    length: 5.45,
    radius: 1.9,
    baseSpeed: 22,
    colors: [0xf0f2f5, 0x1f5299, 0xc7cdd6, 0x2b303a, 0xd98a1c],
  },
  {
    id: 'bus',
    label: 'City Bus',
    width: 2.48,
    length: 9.8,
    radius: 2.4,
    baseSpeed: 18,
    colors: [0x1d68b8, 0xc92c2c, 0x1b8c6f, 0xd6961a],
  },
];

function makeWheel(x, y, z, r = 0.36, w = 0.28, tireMat, rimMat) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const tireGeo = new THREE.CylinderGeometry(r, r, w, 14);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.02, 8);
  rimGeo.rotateZ(Math.PI / 2);
  pivot.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
  return pivot;
}

export function createTrafficMesh(type, colorHex, { nightMode = false } = {}) {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedHeadlightTex && nightMode) sharedHeadlightTex = createHeadlightConeTexture();

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: type.id === 'bus' || type.id === 'van' ? 0.35 : 0.62,
    roughness: type.id === 'bus' || type.id === 'van' ? 0.34 : 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.65, metalness: 0.25 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1626,
    metalness: 0.88,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd2dd, metalness: 0.85, roughness: 0.24 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf7fcff });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xa81212 });

  const W = type.width;
  const L = type.length;

  // Soft contact shadow sized per vehicle
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 1.38, L * 1.18),
    new THREE.MeshBasicMaterial({ map: sharedShadowTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  root.add(shadow);

  const wheels = [];

  if (type.id === 'sedan') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W, 0.56, L), paintMat);
    lower.position.y = 0.62;
    lower.castShadow = true;
    lower.receiveShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.52, L * 0.52), glassMat);
    cabin.position.set(0, 1.12, -0.15);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.08, L * 0.4), paintMat);
    roof.position.set(0, 1.4, -0.18);
    body.add(lower, cabin, roof);
    [[-W * 0.49, 0.36, L * 0.31], [W * 0.49, 0.36, L * 0.31], [-W * 0.49, 0.36, -L * 0.31], [W * 0.49, 0.36, -L * 0.31]]
      .forEach(([x, y, z]) => { const w = makeWheel(x, y, z, 0.36, 0.25, tireMat, rimMat); wheels.push(w); body.add(w); });
  } else if (type.id === 'hatch') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W, 0.56, L), paintMat);
    lower.position.y = 0.6;
    lower.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.58, L * 0.62), glassMat);
    cabin.position.set(0, 1.12, -0.35);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.09, L * 0.56), paintMat);
    roof.position.set(0, 1.43, -0.38);
    body.add(lower, cabin, roof);
    [[-W * 0.49, 0.34, L * 0.32], [W * 0.49, 0.34, L * 0.32], [-W * 0.49, 0.34, -L * 0.33], [W * 0.49, 0.34, -L * 0.33]]
      .forEach(([x, y, z]) => { const w = makeWheel(x, y, z, 0.34, 0.24, tireMat, rimMat); wheels.push(w); body.add(w); });
  } else if (type.id === 'suv') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W, 0.72, L), paintMat);
    lower.position.y = 0.76;
    lower.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.66, L * 0.64), glassMat);
    cabin.position.set(0, 1.42, -0.32);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.1, L * 0.62), paintMat);
    roof.position.set(0, 1.78, -0.32);
    // Roof rails
    const railGeo = new THREE.BoxGeometry(0.06, 0.08, L * 0.48);
    const rL = new THREE.Mesh(railGeo, trimMat); rL.position.set(-W * 0.36, 1.85, -0.32);
    const rR = rL.clone(); rR.position.x = W * 0.36;
    body.add(lower, cabin, roof, rL, rR);
    [[-W * 0.49, 0.43, L * 0.32], [W * 0.49, 0.43, L * 0.32], [-W * 0.49, 0.43, -L * 0.32], [W * 0.49, 0.43, -L * 0.32]]
      .forEach(([x, y, z]) => { const w = makeWheel(x, y, z, 0.43, 0.3, tireMat, rimMat); wheels.push(w); body.add(w); });
  } else if (type.id === 'pickup') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W, 0.66, L), paintMat);
    lower.position.y = 0.74;
    lower.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.68, L * 0.36), glassMat);
    cab.position.set(0, 1.38, 0.42);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.09, L * 0.32), paintMat);
    roof.position.set(0, 1.74, 0.42);
    // Open dark cargo bed liner
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W * 0.84, 0.2, L * 0.42), trimMat);
    bed.position.set(0, 1.0, -L * 0.27);
    body.add(lower, cab, roof, bed);
    [[-W * 0.5, 0.44, L * 0.33], [W * 0.5, 0.44, L * 0.33], [-W * 0.5, 0.44, -L * 0.31], [W * 0.5, 0.44, -L * 0.31]]
      .forEach(([x, y, z]) => { const w = makeWheel(x, y, z, 0.44, 0.32, tireMat, rimMat); wheels.push(w); body.add(w); });
  } else if (type.id === 'van') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(W, 1.72, L), paintMat);
    hull.position.set(0, 1.24, -0.05);
    hull.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.66, 0.14), glassMat);
    windshield.position.set(0, 1.56, L * 0.49);
    windshield.rotation.x = -0.15;
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.16, L * 0.88), trimMat);
    sideStripe.position.set(0, 0.85, -0.08);
    body.add(hull, windshield, sideStripe);
    [[-W * 0.49, 0.39, L * 0.33], [W * 0.49, 0.39, L * 0.33], [-W * 0.49, 0.39, -L * 0.32], [W * 0.49, 0.39, -L * 0.32]]
      .forEach(([x, y, z]) => { const w = makeWheel(x, y, z, 0.39, 0.28, tireMat, rimMat); wheels.push(w); body.add(w); });
  } else {
    // City Bus / Coach
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W, 1.15, L), paintMat);
    lower.position.y = 0.98;
    lower.castShadow = true;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 1.05, L * 0.98), glassMat);
    upper.position.y = 2.02;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, 0.28, L * 0.98), new THREE.MeshStandardMaterial({ color: 0xecf0f5, roughness: 0.45 }));
    roof.position.y = 2.66;
    const whiteBand = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.22, L + 0.02), new THREE.MeshBasicMaterial({ color: 0xf4f6f9 }));
    whiteBand.position.y = 1.38;
    // Amber LED route destination board on front
    const dest = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.22, 0.06), new THREE.MeshBasicMaterial({ color: 0xffb800 }));
    dest.position.set(0, 2.46, L * 0.495);
    body.add(lower, upper, roof, whiteBand, dest);
    [[-W * 0.49, 0.48, L * 0.32], [W * 0.49, 0.48, L * 0.32], [-W * 0.49, 0.48, -L * 0.30], [W * 0.49, 0.48, -L * 0.30]]
      .forEach(([x, y, z]) => { const w = makeWheel(x, y, z, 0.48, 0.34, tireMat, rimMat); wheels.push(w); body.add(w); });
  }

  // Headlights (+Z front) & Tail/Brake lights (-Z rear)
  const lightY = type.id === 'bus' ? 0.85 : type.id === 'van' ? 0.82 : 0.66;
  const hGeo = new THREE.BoxGeometry(0.42, 0.14, 0.08);
  const hL = new THREE.Mesh(hGeo, headMat);
  hL.position.set(-W * 0.34, lightY, L * 0.5 + 0.01);
  const hR = hL.clone();
  hR.position.x = W * 0.34;

  const tGeo = new THREE.BoxGeometry(0.44, 0.14, 0.08);
  const tL = new THREE.Mesh(tGeo, tailMat);
  tL.position.set(-W * 0.34, lightY, -L * 0.5 - 0.01);
  const tR = tL.clone();
  tR.position.x = W * 0.34;
  body.add(hL, hR, tL, tR);

  // Soft feathered headlight cone projection on Neon Harbor
  if (nightMode && sharedHeadlightTex) {
    const beamGeo = new THREE.PlaneGeometry(W * 2.9, 14);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.rotateY(Math.PI);
    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        map: sharedHeadlightTex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.position.set(0, 0.1, L * 0.5 + 7.0);
    body.add(beam);
  }

  return { root, wheels, tailMat };
}

export function spawnTraffic(track, density = 'light') {
  const count = density === 'heavy' ? 16 : density === 'light' ? 8 : 0;
  if (count === 0) return [];

  const n = track.samples.length;
  const nightMode = track.def.theme === 'night';
  const laneOffsets = [
    track.roadHalf * 0.52,    // Outer right lane (same direction)
    -track.roadHalf * 0.06,   // Center lane (same direction)
    -track.roadHalf * 0.56,   // Far left lane (oncoming in heavy mode!)
  ];

  const list = [];
  for (let i = 0; i < count; i++) {
    // Weighted variety so sedans/hatches/SUVs are common, vans/pickups medium, buses memorable!
    const roll = Math.random();
    let typeIdx;
    if (roll < 0.24) typeIdx = 0;      // Sedan
    else if (roll < 0.44) typeIdx = 1; // Hatchback
    else if (roll < 0.64) typeIdx = 2; // SUV
    else if (roll < 0.78) typeIdx = 3; // Pickup
    else if (roll < 0.90) typeIdx = 4; // Van
    else typeIdx = 5;                  // City Bus

    const type = TRAFFIC_TYPES[typeIdx];
    const color = type.colors[Math.floor(Math.random() * type.colors.length)];

    // Spread traffic cleanly around track, avoiding the starting grid (t ~ 0.94..1.0 and 0..0.06)
    const t = 0.07 + (i / count) * 0.84;
    const sIdx = Math.floor(t * n) % n;
    const sample = track.samples[sIdx];

    // Heavy mode adds ~25% oncoming vehicles in the far left lane for high-adrenaline weaving!
    const isOncoming = density === 'heavy' && i % 4 === 2 && type.id !== 'bus';
    const laneOffset = isOncoming
      ? laneOffsets[2]
      : laneOffsets[i % 2 === 0 ? 0 : 1];

    const mesh = createTrafficMesh(type, color, { nightMode });
    const speedVar = 0.88 + Math.random() * 0.26;
    const baseSpeed = type.baseSpeed * speedVar * (isOncoming ? 0.78 : 1.0);

    const pos = sample.point.clone().addScaledVector(sample.right, laneOffset);
    const dirSign = isOncoming ? -1 : 1;
    const yaw = Math.atan2(sample.tangent.x * dirSign, sample.tangent.z * dirSign);
    mesh.root.position.copy(pos);
    mesh.root.rotation.y = yaw;

    list.push({
      id: `traffic-${i}`,
      type,
      mesh,
      t,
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
    });
  }

  return list;
}

export function stepTraffic(traffic, track, dt) {
  const n = track.samples.length;
  const totalLen = track.totalLength;

  // Smart anti-stacking headway check in same lane & direction
  for (let i = 0; i < traffic.length; i++) {
    const v = traffic[i];
    let targetSpd = v.baseSpeed;
    v.braking = false;
    v.hitCooldown = Math.max(0, v.hitCooldown - dt);
    v.nearMissCooldown = Math.max(0, v.nearMissCooldown - dt);

    for (let j = 0; j < traffic.length; j++) {
      if (i === j) continue;
      const o = traffic[j];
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

    // Slow down slightly for tight corners
    const lookIdx = (v.sIdx + v.dirSign * 10 + n) % n;
    const curv = track.samples[lookIdx].curvature;
    if (curv > 0.34) targetSpd *= 0.72;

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
    v.wheelSpin += v.speed * dt * 2.1;

    v.mesh.root.position.copy(v.pos);
    v.mesh.root.rotation.y = v.yaw;
    v.mesh.wheels.forEach((w) => { w.rotation.x = v.wheelSpin; });
    v.mesh.tailMat.color.setHex(v.braking ? 0xff2222 : 0x991212);
  }
}

export function resolveTrafficInteractions(racers, traffic, effects, onPlayerImpact, onNearMiss) {
  for (const r of racers) {
    for (const v of traffic) {
      // Transform racer position into traffic vehicle's exact local (right, forward) basis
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
        // Forgiving lateral/longitudinal push out so player never gets wedged inside a bus/van
        const penX = halfW - Math.abs(localX);
        const penZ = halfL - Math.abs(localZ);
        let pushLocalX = 0;
        let pushLocalZ = 0;
        if (penX < penZ) {
          pushLocalX = Math.sign(localX || 1) * (penX + 0.15);
        } else {
          pushLocalZ = Math.sign(localZ || 1) * (penZ + 0.15);
        }
        const wx = pushLocalX * rx + pushLocalZ * fx;
        const wz = pushLocalX * rz + pushLocalZ * fz;
        r.pos.x += wx;
        r.pos.z += wz;

        // Bounce velocity cleanly away + spark burst
        const len = Math.max(0.001, Math.hypot(wx, wz));
        const nx = wx / len;
        const nz = wz / len;
        const vFx = Math.sin(v.yaw) * v.speed;
        const vFz = Math.cos(v.yaw) * v.speed;
        const rvx = r.vx - vFx;
        const rvz = r.vz - vFz;
        const relDot = rvx * nx + rvz * nz;
        if (relDot < 0) {
          r.vx -= nx * relDot * 1.25;
          r.vz -= nz * relDot * 1.25;
          r.vx *= 0.82;
          r.vz *= 0.82;
        }

        if (v.hitCooldown <= 0) {
          v.hitCooldown = 0.35;
          v.nearMissCooldown = 1.5;
          const strength = Math.min(1, Math.max(0.3, Math.abs(relDot) / 22));
          if (effects) effects.emitSparkBurst((r.pos.x + v.pos.x) * 0.5, r.pos.y + 0.6, (r.pos.z + v.pos.z) * 0.5, 10);
          if (r.isPlayer && onPlayerImpact) onPlayerImpact(strength);
        }
      } else if (
        r.isPlayer &&
        v.nearMissCooldown <= 0 &&
        v.hitCooldown <= 0 &&
        r.speed > 38 &&
        Math.abs(localX) < halfW + 1.85 &&
        Math.abs(localZ) < halfL + 1.2
      ) {
        // Thrilling near-miss bonus when zipping tightly past traffic at >135 km/h!
        v.nearMissCooldown = 2.0;
        r.driftScore += 150;
        r.nitro = Math.min(100, r.nitro + 8);
        if (onNearMiss) onNearMiss(v.type.label);
      }
    }
  }
}
