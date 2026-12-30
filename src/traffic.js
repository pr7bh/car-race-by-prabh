import * as THREE from 'three';
import { LITE } from './scenery.js';
import { createTrafficCar } from './traffic-cars.js';
import { ROAD_HEIGHT, roll } from './wheels.js';

// Everyday vehicles with their real mass and size. `share`: how many of a hundred are of this kind.
export const TRAFFIC_TYPES = [
  { id: 'sedan',  label: 'Sedan',        share: 22, width: 1.78, length: 4.62, mass: 1.25, baseSpeed: 29, spokes: 5,  colors: [0xdbe1e8, 0x1e2e46, 0x7d1920, 0x454d59, 0x1c2028, 0xc9c5ba] },
  { id: 'hatch',  label: 'Hatchback',    share: 19, width: 1.76, length: 4.10, mass: 1.00, baseSpeed: 31, spokes: 10, colors: [0xe0a800, 0x147d96, 0xb5281e, 0x56606e, 0xf2f4f7, 0x227a4d] },
  { id: 'suv',    label: 'SUV',          share: 18, width: 1.90, length: 4.50, mass: 1.85, baseSpeed: 27, spokes: 5,  colors: [0x1a382c, 0x172136, 0xb5a68b, 0x16181f, 0x626a75, 0x542026] },
  { id: 'taxi',   label: 'Taxi',         share: 11, width: 1.95, length: 5.10, mass: 1.70, baseSpeed: 28, spokes: 12, colors: [0xd49200] },
  { id: 'pickup', label: 'Pickup Truck', share: 12, width: 1.86, length: 5.15, mass: 2.10, baseSpeed: 24, spokes: 8,  colors: [0x8a1f18, 0x274c70, 0xdfe2e6, 0x544434, 0x353b45] },
  { id: 'van',    label: 'Van',          share: 10, width: 2.02, length: 5.30, mass: 2.25, baseSpeed: 22, spokes: 5,  colors: [0xf0f2f5, 0x1b4b91, 0xc2c8d1, 0x272c36, 0x8c3f16] },
  { id: 'truck',  label: 'Box Truck',    share: 8,  width: 2.30, length: 7.10, mass: 5.40, baseSpeed: 20, spokes: 8,  colors: [0xe8ebef, 0x195ea8, 0x9c2020, 0x177d62] },
];

export function spawnTraffic(track, density = 'light') {
  const count = density === 'heavy' ? 16 : density === 'light' ? 8 : 0;
  if (count === 0) return [];

  const n = track.samples.length;
  const castsShadow = track.def.theme !== 'night' && !LITE;
  const laneOffsets = [
    track.roadHalf * 0.52,
    -track.roadHalf * 0.06,
    -track.roadHalf * 0.56,
  ];

  const list = [];
  for (let i = 0; i < count; i++) {
    let draw = Math.random() * 100;
    const type = TRAFFIC_TYPES.find(({ share }) => (draw -= share) < 0) ?? TRAFFIC_TYPES[0];
    const color = type.colors[Math.floor(Math.random() * type.colors.length)];

    const t = 0.07 + (i / count) * 0.84;
    const sIdx = Math.floor(t * n) % n;
    const sample = track.samples[sIdx];

    const isOncoming = density === 'heavy' && i % 4 === 2 && type.id !== 'truck';
    const laneOffset = isOncoming ? laneOffsets[2] : laneOffsets[i % 2 === 0 ? 0 : 1];

    const mesh = createTrafficCar(type.id, color, castsShadow);
    if (!mesh) return []; // the models are still on their way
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
      v.wheelSpin = roll(v.wheelSpin, spd * dt, v.mesh.wheelRadius, v.type.spokes);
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
      v.mesh.turn(v.wheelSpin);
      v.mesh.lampState.hazard.value = hazardBlink ? 1 : 0;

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
        v.mesh.lampState.hazard.value = 0;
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
    v.wheelSpin = roll(v.wheelSpin, v.speed * dt, v.mesh.wheelRadius, v.type.spokes);

    v.mesh.root.position.copy(v.pos);
    v.mesh.root.rotation.set(-THREE.MathUtils.lerp(s0.tangent.y, s1.tangent.y, frac) * v.dirSign, v.yaw, 0, 'YXZ');
    v.mesh.body.rotation.z = 0;
    v.mesh.turn(v.wheelSpin);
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
              isHeavy ? 64 : 24,
              r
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
