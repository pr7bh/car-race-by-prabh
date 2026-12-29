import * as THREE from 'three';
import { roll } from './wheels.js';

const HEAVY = 22; // m/s straight into a wall or another car: a heavy crash

export function createRacerState({ id, name, isPlayer, spec, color, stripe, slot, mesh, startLap = 1 }) {
  return {
    id,
    name,
    isPlayer,
    spec,
    color,
    stripe,
    mesh,
    pos: slot.position.clone(),
    yaw: slot.yaw,
    vx: 0,
    vz: 0,
    speed: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    steerVisual: 0,
    roll: 0,
    pitch: 0,
    wheelSpin: 0,
    trackIndex: slot.index,
    prevTrackT: slot.sample.t,
    lap: startLap,
    maxTInLap: 0,
    lapStartTime: 0,
    bestLap: null,
    finished: false,
    finishTime: null,
    progress: 0,
    rank: 1,
    wrongWay: false,
    onCurb: false,
    offRoad: false,
    drifting: false,
    driftIntensity: 0,
    driftCombo: 0,
    driftScore: 0,
    driftHoldTime: 0,
    driftTier: 0, // 0=none, 1=MINI, 2=SUPER, 3=ULTRA
    lastMiniTurbo: null,
    nitro: 50,         // start with half tank so players can feel boost right away
    boosting: false,
    boostTimer: 0,
    topSpeedReached: 0,
    // AI params
    aiLaneOffset: (Math.random() - 0.5) * 4.5,
    aiLaneTimer: 2 + Math.random() * 4,
    aiSkill: 0.92 + Math.random() * 0.08,
    skidAccum: 0,
    smokeAccum: 0,
    wallHitCooldown: 0,
  };
}

export function computeAIControls(racer, track, diffMult, playerProgress, dt) {
  const n = track.samples.length;
  const lookAheadSteps = 12;
  const targetIdx = (racer.trackIndex + lookAheadSteps) % n;
  const farIdx = (racer.trackIndex + 26) % n;
  const targetSample = track.samples[targetIdx];
  const farSample = track.samples[farIdx];

  // Gently vary racing lane offset
  racer.aiLaneTimer -= dt;
  if (racer.aiLaneTimer <= 0) {
    racer.aiLaneTimer = 2.5 + Math.random() * 4;
    racer.aiLaneOffset = (Math.random() - 0.5) * (track.roadHalf * 1.15);
  }

  const tx = targetSample.point.x + targetSample.right.x * racer.aiLaneOffset;
  const tz = targetSample.point.z + targetSample.right.z * racer.aiLaneOffset;

  const dx = tx - racer.pos.x;
  const dz = tz - racer.pos.z;
  const desiredYaw = Math.atan2(dx, dz);
  let yawErr = desiredYaw - racer.yaw;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;

  const steer = THREE.MathUtils.clamp(yawErr * 2.1, -1, 1);

  // Corner braking based on upcoming curvature
  const maxCurv = Math.max(targetSample.curvature, farSample.curvature * 0.85);
  const cornerFactor = maxCurv > 0.42 ? 0.62 : maxCurv > 0.25 ? 0.8 : 1.0;

  // Mild rubber-banding to keep packs competitive
  const gap = playerProgress - racer.progress;
  const rubber = THREE.MathUtils.clamp(gap * 0.28, -0.09, 0.14);
  const targetSpeed = racer.spec.topSpeed * diffMult * racer.aiSkill * cornerFactor * (1 + rubber);

  const throttle = racer.forwardSpeed < targetSpeed ? 1 : 0.2;
  const brake = racer.forwardSpeed > targetSpeed + 9 ? 0.7 : 0;
  const drift = Math.abs(yawErr) > 0.52 && racer.forwardSpeed > 28;
  const boost = racer.nitro > 60 && maxCurv < 0.16 && Math.abs(yawErr) < 0.18 && gap > 0.03;

  return { throttle, brake, steer, drift, boost };
}

export function stepCarPhysics(racer, controls, track, dt, effects, onImpact, raceTime, totalLaps, isActiveRace) {
  const { spec } = racer;
  const fx = Math.sin(racer.yaw);
  const fz = Math.cos(racer.yaw);
  const rx = -fz;
  const rz = fx;

  // Project velocity onto car basis
  let fwd = racer.vx * fx + racer.vz * fz;
  let lat = racer.vx * rx + racer.vz * rz;

  // Nitro / Boost handling
  const wantsBoost = controls.boost && (racer.nitro > 4 || racer.boostTimer > 0) && controls.throttle >= 0;
  if (wantsBoost && fwd > 6) {
    racer.boosting = true;
    if (racer.boostTimer > 0) {
      racer.boostTimer = Math.max(0, racer.boostTimer - dt);
    } else {
      racer.nitro = Math.max(0, racer.nitro - 28 * dt);
    }
  } else {
    racer.boosting = false;
    if (racer.boostTimer > 0) {
      racer.boostTimer = Math.max(0, racer.boostTimer - dt);
      racer.boosting = true;
    }
  }

  // Acceleration & braking
  const surfaceCap = racer.offRoad ? 0.66 : 1.0;
  const maxFwd = (spec.topSpeed + (racer.boosting ? spec.boostPower : 0)) * surfaceCap;

  if (controls.throttle > 0) {
    const boostMult = racer.boosting ? 1.65 : 1.0;
    const accelCurve = 1 - Math.pow(Math.max(0, fwd) / (maxFwd + 12), 2.1);
    fwd += spec.accel * boostMult * Math.max(0.28, accelCurve) * controls.throttle * dt;
  }

  if (controls.brake > 0) {
    if (fwd > 2.5) {
      fwd -= 48 * controls.brake * dt;
    } else {
      fwd -= 20 * controls.brake * dt;
      fwd = Math.max(-18, fwd);
    }
  }

  // Mild drag while on throttle so cars genuinely reach spec topSpeed; stronger engine braking when coasting
  const drag = racer.offRoad ? 2.15 : (controls.throttle > 0 ? 0.14 : 0.48);
  fwd *= Math.max(0, 1 - drag * dt);
  if (fwd > maxFwd) {
    fwd = THREE.MathUtils.lerp(fwd, maxFwd, Math.min(1, dt * 3.5));
  }

  // Steering (speed-sensitive, reverses direction when backing up)
  const absFwd = Math.abs(fwd);
  const steerDir = fwd >= -0.5 ? 1 : -1;
  const steerScale = THREE.MathUtils.clamp(absFwd / 12, 0.25, 1.0) * (1 - THREE.MathUtils.clamp(absFwd / 140, 0, 0.34));
  const isDriftingInput = controls.drift && absFwd > 14;
  const driftTurnBonus = isDriftingInput ? 1.38 : 1.0;
  racer.yaw += controls.steer * spec.handling * steerScale * driftTurnBonus * steerDir * dt;

  // Lateral tire grip (drifting loosens rear traction!)
  const grip = isDriftingInput ? spec.driftGrip : (racer.offRoad ? 4.8 : spec.grip);
  lat *= Math.max(0, 1 - grip * dt);

  // Subtle drift kick-out for satisfying arc
  if (isDriftingInput && Math.abs(controls.steer) > 0.12) {
    lat += controls.steer * 22.0 * dt * Math.min(1, absFwd / 28);
    fwd *= Math.max(0, 1 - 0.12 * dt);
  }

  // Recompute world velocity from new heading
  const nfx = Math.sin(racer.yaw);
  const nfz = Math.cos(racer.yaw);
  const nrx = -nfz;
  const nrz = nfx;
  racer.vx = nfx * fwd + nrx * lat;
  racer.vz = nfz * fwd + nrz * lat;
  racer.forwardSpeed = fwd;
  racer.lateralSpeed = lat;
  racer.speed = Math.hypot(racer.vx, racer.vz);

  // Track top speed (KM/H display uses ~3.6 factor)
  const kmh = Math.round(racer.speed * 3.6);
  if (kmh > racer.topSpeedReached) racer.topSpeedReached = kmh;

  // Integrate position
  racer.pos.x += racer.vx * dt;
  racer.pos.z += racer.vz * dt;

  // Query nearest track point
  const q = track.query(racer.pos.x, racer.pos.z, racer.trackIndex);
  racer.trackIndex = q.index;
  // Climb with the slope, or the car would sink into hills and float down from them. The rest is smoothed.
  const climb = (racer.vx * q.tangent.x + racer.vz * q.tangent.z) * q.tangent.y * dt;
  racer.pos.y = THREE.MathUtils.lerp(racer.pos.y + climb, q.elevation, Math.min(1, dt * 18));

  // Surface detection
  racer.onCurb = q.absLateral > track.roadHalf - 0.5 && q.absLateral < track.roadHalf + 1.5;
  racer.offRoad = q.absLateral > track.roadHalf + 1.35;

  // Barrier collision (forgiving glancing bounce, never sticks)
  const wallLimit = track.barrierOffset - 1.35;
  racer.wallHitCooldown = Math.max(0, racer.wallHitCooldown - dt);
  if (q.absLateral > wallLimit) {
    const sign = Math.sign(q.lateral);
    const pen = q.absLateral - wallLimit;
    racer.pos.x -= q.right.x * sign * pen;
    racer.pos.z -= q.right.z * sign * pen;

    const vn = racer.vx * q.right.x * sign + racer.vz * q.right.z * sign;
    if (vn > 0) {
      racer.vx -= q.right.x * sign * vn * 1.32;
      racer.vz -= q.right.z * sign * vn * 1.32;
      racer.vx *= 0.88;
      racer.vz *= 0.88;
      if (racer.wallHitCooldown <= 0 && vn > 3.5) {
        racer.wallHitCooldown = 0.2;
        if (effects) {
          const x = racer.pos.x + q.right.x * sign * 1.2;
          const z = racer.pos.z + q.right.z * sign * 1.2;
          if (vn > HEAVY) effects.emitDebrisBurst(x, racer.pos.y, z, racer.color, racer.color, 24);
          else effects.emitSparkBurst(x, racer.pos.y, z, 9);
        }
        if (racer.isPlayer && onImpact) onImpact(Math.min(1, vn / 24), vn > HEAVY);
      }
    }
  }

  // Wrong-way detection
  const headingDot = nfx * q.tangent.x + nfz * q.tangent.z;
  racer.wrongWay = isActiveRace && racer.forwardSpeed > 4 && headingDot < -0.35;

  // Drift state, Mini-Turbo charge tiers & Nitro charging
  const slip = Math.abs(lat);
  const driftInt = THREE.MathUtils.clamp((slip - 1.7) / 9.5, 0, 1);
  racer.driftIntensity = driftInt;
  const wasDrifting = racer.drifting;
  racer.drifting = driftInt > 0.12 && racer.speed > 14 && !racer.offRoad;
  racer.lastMiniTurbo = null;

  if (racer.drifting) {
    racer.driftHoldTime += dt;
    racer.driftTier = racer.driftHoldTime > 1.85 ? 3 : racer.driftHoldTime > 1.05 ? 2 : racer.driftHoldTime > 0.45 ? 1 : 0;
    const pts = Math.round((48 + driftInt * 95) * dt * (racer.isPlayer ? 1 : 0.4));
    racer.driftCombo += pts;
    racer.driftScore += pts;
    racer.nitro = Math.min(100, racer.nitro + (18 + driftInt * 22) * dt);
  } else {
    // Releasing a charged drift fires an exhilarating automatic Mini-Turbo exit surge!
    if (wasDrifting && racer.driftTier > 0 && !racer.offRoad) {
      const dur = racer.driftTier === 3 ? 1.35 : racer.driftTier === 2 ? 0.90 : 0.52;
      racer.boostTimer = Math.max(racer.boostTimer, dur);
      racer.lastMiniTurbo = racer.driftTier;
    }
    racer.driftHoldTime = 0;
    racer.driftTier = 0;
    if (racer.driftCombo > 0) racer.driftCombo = 0;
  }

  // Passive slight nitro regen while driving cleanly at high speed
  if (racer.speed > 36 && !racer.boosting) {
    racer.nitro = Math.min(100, racer.nitro + 1.4 * dt);
  }

  // Emit drift smoke / tire rain spray / gravel dust / skid marks
  if (effects) {
    const rearX = racer.pos.x - nfx * 1.38;
    const rearZ = racer.pos.z - nfz * 1.38;
    const isRainSpray = track.def?.rainy && racer.speed > 20 && !racer.offRoad;
    if (racer.drifting || isRainSpray || (racer.offRoad && racer.speed > 12)) {
      racer.smokeAccum += dt;
      if (racer.smokeAccum >= (isRainSpray && !racer.drifting ? 0.08 : 0.045)) {
        racer.smokeAccum = 0;
        const driftColor = racer.driftTier === 3 ? 0xffe47a : racer.driftTier === 2 ? 0x5eeeff : 0xeef3f8;
        for (const side of [-1, 1]) {
          effects.emit({
            x: rearX + nrx * side * 0.95,
            y: racer.pos.y + 0.25,
            z: rearZ + nrz * side * 0.95,
            vx: (Math.random() - 0.5) * 1.6,
            vy: isRainSpray ? 2.1 + Math.random() * 1.6 : 1.4 + Math.random() * 1.4,
            vz: (Math.random() - 0.5) * 1.6,
            color: racer.offRoad ? 0xc2ab82 : isRainSpray && !racer.drifting ? 0xbddcff : driftColor,
            sizeStart: 0.55,
            sizeEnd: racer.offRoad ? 2.5 : isRainSpray ? 2.8 : 2.1,
            life: isRainSpray && !racer.drifting ? 0.36 : 0.5,
            opacity: racer.offRoad ? 0.4 : isRainSpray && !racer.drifting ? 0.28 : 0.38,
          });
        }
      }
      if (!racer.offRoad && racer.drifting) {
        racer.skidAccum += dt;
        if (racer.skidAccum >= 0.04) {
          const way = Math.atan2(racer.vx, racer.vz);
          const length = racer.speed * racer.skidAccum * 1.06;
          racer.skidAccum = 0;
          for (const side of [-1, 1]) {
            effects.addSkid(rearX + nrx * side * 0.8, racer.pos.y, rearZ + nrz * side * 0.8, way, length);
          }
        }
      }
    }
  }

  // Visual suspension, wheels, brake lights, flames
  racer.steerVisual = THREE.MathUtils.lerp(racer.steerVisual, controls.steer * 0.42, Math.min(1, dt * 12));
  const targetRoll = -THREE.MathUtils.clamp(lat * 0.012 + controls.steer * 0.045 * Math.min(1, absFwd / 35), -0.14, 0.14);
  const targetPitch = THREE.MathUtils.clamp((controls.brake > 0 ? 0.05 : 0) - (controls.throttle * (racer.boosting ? 0.065 : 0.025)), -0.075, 0.06);
  racer.roll = THREE.MathUtils.lerp(racer.roll, targetRoll, Math.min(1, dt * 10));
  racer.pitch = THREE.MathUtils.lerp(racer.pitch, targetPitch, Math.min(1, dt * 10));
  racer.wheelSpin = roll(racer.wheelSpin, fwd * dt, racer.mesh.wheelRadius, racer.mesh.spokes);

  const curbShake = racer.onCurb && racer.speed > 12 ? Math.sin(raceTime * 42) * 0.015 : 0;

  const m = racer.mesh;
  m.root.position.set(racer.pos.x, racer.pos.y + curbShake, racer.pos.z);
  // Lean with the slope of the road, seen along the direction the car points
  const slope = Math.sin(racer.yaw) * q.tangent.x * q.tangent.y + Math.cos(racer.yaw) * q.tangent.z * q.tangent.y;
  racer.slope = THREE.MathUtils.lerp(racer.slope || 0, slope, Math.min(1, dt * 12));
  m.root.rotation.set(-racer.slope, racer.yaw, 0, 'YXZ');
  m.body.rotation.z = racer.roll;
  m.body.rotation.x = racer.pitch;

  m.turnWheels(racer.wheelSpin, racer.steerVisual);

  racer.braking = controls.brake > 0 || isDriftingInput;
  m.tailMat.color.setHex(racer.braking ? 0xff2222 : 0x700c0c);

  m.burn(racer.boosting, dt);

  // Lap & progress tracking (only advance if crossing forward after passing > 65% of lap)
  let crossedLap = false;
  let justFinished = false;
  if (isActiveRace && !racer.finished) {
    if (q.t > racer.maxTInLap && q.t < 0.96) {
      racer.maxTInLap = q.t;
    }
    if (racer.prevTrackT > 0.82 && q.t < 0.18 && racer.maxTInLap > 0.65) {
      const lapDuration = raceTime - racer.lapStartTime;
      if (racer.bestLap === null || lapDuration < racer.bestLap) {
        racer.bestLap = lapDuration;
      }
      racer.lapStartTime = raceTime;
      racer.maxTInLap = q.t;
      if (racer.lap >= totalLaps) {
        racer.finished = true;
        racer.finishTime = raceTime;
        racer.progress = totalLaps + 1 + (10000 - racer.finishTime) * 0.0001;
        justFinished = true;
      } else {
        racer.lap += 1;
        crossedLap = true;
      }
    }
    racer.prevTrackT = q.t;

    // Effective progress value for ranking (only update while still racing!)
    if (!racer.finished) {
      const lapAdj = racer.lap === 1 && q.t > 0.78 && racer.maxTInLap < 0.3 ? q.t - 1.0 : q.t;
      racer.progress = (racer.lap - 1) + lapAdj;
    }
  } else if (racer.finished) {
    racer.progress = totalLaps + 1 + (10000 - racer.finishTime) * 0.0001;
  }

  return { crossedLap, justFinished };
}

export function resolveCarCollisions(racers, effects, onPlayerImpact) {
  const MIN_DIST = 2.65;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < MIN_DIST) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (MIN_DIST - dist) * 0.52;
        a.pos.x -= nx * overlap;
        a.pos.z -= nz * overlap;
        b.pos.x += nx * overlap;
        b.pos.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const rel = rvx * nx + rvz * nz;
        if (rel < 0) {
          const imp = -rel * 0.72;
          a.vx -= nx * imp;
          a.vz -= nz * imp;
          b.vx += nx * imp;
          b.vz += nz * imp;
          if (imp > 2.5) {
            if (effects) {
              effects.emitSparkBurst((a.pos.x + b.pos.x) * 0.5, a.pos.y + 0.5, (a.pos.z + b.pos.z) * 0.5, 6);
            }
            if ((a.isPlayer || b.isPlayer) && onPlayerImpact) {
              onPlayerImpact(Math.min(1, imp / 16), -rel > HEAVY, a.isPlayer ? b : a);
            }
          }
        }
      }
    }
  }
}
