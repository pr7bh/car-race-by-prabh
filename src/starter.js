import * as THREE from 'three';

// Procedural animation for the race starter: a pose is a handful of angles, and the rig turns them
// into bone rotations. Arms are aimed directly, legs use inverse kinematics so feet stay planted.

const RAD = Math.PI / 180;
const DOWN = new THREE.Vector3(0, -1, 0);
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _hip = new THREE.Vector3();
const _ankle = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _knee = new THREE.Vector3();

// Angles in degrees, distances in meters. Arms (l = her left, r = her right): Abd raises the arm
// from hanging down, Az swings a raised arm from the side to the front, Tw turns the elbow, El bends it.
const NEUTRAL = {
  lAbd: 10, lAz: 30, lTw: 0, lEl: 14, lWr: 0,
  rAbd: 10, rAz: 30, rTw: 0, rEl: 14, rWr: 0,
  hipX: 0, hipY: 0, hipTilt: 0, hipYaw: 0,
  twist: 0, lean: 0, side: 0,
  headYaw: 0, headPitch: 0,
  stance: 0, heel: 0,
  poleEl: 70, poleAz: -30, // direction of the flag pole: elevation, and angle from ahead to her left
};

export const POSES = {
  // Weight on one leg, hand on the hip, flag resting on the shoulder
  idle: { lAbd: 46, lAz: -8, lTw: -82, lEl: 98, rAbd: 22, rAz: 62, rTw: 12, rEl: 118, hipX: -0.03, hipTilt: 4, side: -3, poleEl: 58, poleAz: -165 },
  walk: { lAbd: 8, lAz: 90, lEl: 18, rAbd: 22, rAz: 62, rTw: 12, rEl: 118, poleEl: 58, poleAz: -165 },
  run: { lAbd: 10, lAz: 90, lEl: 78, rAbd: 16, rAz: 90, rEl: 84, lean: 9, poleEl: 62, poleAz: -10 },
  // Arm straight out to the cars on her left / right
  pointLeft: { lAbd: 84, lAz: 58, lEl: 3, rAbd: 22, rAz: 62, rTw: 12, rEl: 118, twist: 14, headYaw: 24, hipX: 0.03, hipTilt: -4, side: 3, poleEl: 58, poleAz: -165 },
  pointRight: { rAbd: 84, rAz: 58, rEl: 3, lAbd: 46, lAz: -8, lTw: -82, lEl: 98, twist: -14, headYaw: -24, hipX: -0.03, hipTilt: 4, side: -3, poleEl: 8, poleAz: -30 },
  // Everything up: here it comes...
  armsUp: { lAbd: 160, lAz: 12, lEl: 6, rAbd: 162, rAz: 12, rEl: 4, lean: -7, headPitch: -4, hipY: 0.015, stance: 0.5, poleEl: 78, poleAz: -80 },
  // ...GO! Arms slash down past the hips, deep in the knees
  slash: { lAbd: -34, lAz: 90, lEl: 8, rAbd: -30, rAz: 90, rEl: 6, lean: 30, headPitch: -22, hipY: -0.15, stance: 0.4, heel: 10, poleEl: -28, poleAz: 172 },
  wave: { lAbd: 46, lAz: -8, lTw: -82, lEl: 98, rAbd: 152, rAz: 10, rEl: 14, hipX: -0.03, hipTilt: 4, poleEl: 74, poleAz: -80 },
  cheer: { lAbd: 158, lAz: 14, lEl: 22, rAbd: 158, rAz: 14, rEl: 16, lean: -5, stance: 0.4, poleEl: 76, poleAz: -80 },
};

export class StarterRig {
  constructor(model) {
    this.bones = {};
    model.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.pose = { ...NEUTRAL, ...POSES.idle };
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.stride = 0; // walk cycle, 0..1
    this.gait = 0; // 0 = standing, 1 = walking or running
    this.poleDir = new THREE.Vector3(0, 1, 0);
    this.handPos = new THREE.Vector3();

    // Rest positions of the joints in character space (no bone is rotated in the rest pose)
    const at = {};
    const collect = (bone, base) => {
      at[bone.name] = base.clone().add(bone.position);
      bone.children.forEach((c) => c.isBone && collect(c, at[bone.name]));
    };
    collect(this.bones.hips, new THREE.Vector3());
    this.rest = at;

    const toDown = (a, b) => new THREE.Quaternion().setFromUnitVectors(_v.subVectors(at[b], at[a]).normalize(), DOWN);
    this.arms = [['L', 1], ['R', -1]].map(([s, sign]) => ({
      key: s.toLowerCase(), sign,
      clav: this.bones[`clav${s}`], arm: this.bones[`arm${s}`], fore: this.bones[`fore${s}`], hand: this.bones[`hand${s}`],
      armRest: toDown(`arm${s}`, `fore${s}`), foreRest: toDown(`fore${s}`, `hand${s}`),
      armQ: new THREE.Quaternion(), foreQ: new THREE.Quaternion(),
    }));
    this.legs = [['L', 1], ['R', -1]].map(([s, sign]) => ({
      sign,
      thigh: this.bones[`thigh${s}`], shin: this.bones[`shin${s}`], foot: this.bones[`foot${s}`],
      thighRest: _v.subVectors(at[`shin${s}`], at[`thigh${s}`]).normalize().clone(),
      shinRest: _v.subVectors(at[`foot${s}`], at[`shin${s}`]).normalize().clone(),
      l1: at[`shin${s}`].distanceTo(at[`thigh${s}`]), l2: at[`foot${s}`].distanceTo(at[`shin${s}`]),
      ankle: at[`foot${s}`],
      q: new THREE.Quaternion(),
    }));
    this.midX = (this.legs[0].ankle.x + this.legs[1].ankle.x) / 2;
    this.midZ = (this.legs[0].ankle.z + this.legs[1].ankle.z) / 2;
  }

  // Ease towards a pose. `extra` holds small additions for this frame, such as swaying or waving.
  aim(name, extra, rate, dt) {
    const target = POSES[name];
    const k = 1 - Math.exp(-rate * dt);
    for (const key in NEUTRAL) {
      let v = target[key] ?? NEUTRAL[key];
      if (extra && extra[key] !== undefined) v += extra[key];
      this.pose[key] += (v - this.pose[key]) * k;
    }
  }

  // `velX`, `velZ`: movement in character space, `lookYaw`, `lookPitch`: extra head turn in degrees
  solve(dt, { velX = 0, velZ = 0, lookYaw = 0, lookPitch = 0 } = {}) {
    const p = this.pose;
    const b = this.bones;
    const speed = Math.hypot(velX, velZ);
    this.gait += (Math.min(1, speed / 0.5) - this.gait) * (1 - Math.exp(-10 * dt));
    const reach = THREE.MathUtils.clamp(0.13 + speed * 0.12, 0.13, 0.42); // half a step length
    this.stride = (this.stride + (speed * dt) / (reach * 4)) % 1;
    const cycle = this.stride * Math.PI * 2;
    const running = THREE.MathUtils.smoothstep(speed, 1.8, 3);
    this.lookYaw += (lookYaw - this.lookYaw) * (1 - Math.exp(-7 * dt));
    this.lookPitch += (lookPitch - this.lookPitch) * (1 - Math.exp(-7 * dt));

    // Hips, with sway and bounce while walking
    const g = this.gait;
    b.hips.position.copy(this.rest.hips);
    b.hips.position.x += p.hipX + Math.sin(cycle) * 0.022 * g;
    b.hips.position.y += p.hipY - g * (0.03 + running * 0.02) + Math.cos(cycle * 2) * 0.014 * g * (1 + running * 2);
    b.hips.rotation.set(0, (p.hipYaw + Math.cos(cycle) * 7 * g) * RAD, (p.hipTilt + Math.sin(cycle) * 4.5 * g) * RAD);

    // Spine and head
    const sway = -Math.sin(cycle) * 3 * g;
    for (const bone of [b.spine, b.chest]) {
      bone.rotation.set(p.lean * 0.5 * RAD, (p.twist * 0.5 - Math.cos(cycle) * 5 * g) * RAD, (p.side * 0.5 + sway - p.hipTilt * 0.4) * RAD);
    }
    const yaw = THREE.MathUtils.clamp(p.headYaw + this.lookYaw, -72, 72);
    const pitch = p.headPitch + this.lookPitch;
    b.neck.rotation.set(pitch * 0.4 * RAD, yaw * 0.4 * RAD, 0);
    b.head.rotation.set(pitch * 0.6 * RAD, yaw * 0.6 * RAD, -yaw * 0.06 * RAD);

    // Arms, aimed in the space of the chest
    for (const a of this.arms) {
      const k = a.key;
      const swing = Math.cos(cycle) * a.sign * (k === 'r' ? 0.45 : 1) * (18 + running * 16) * g;
      const abd = p[`${k}Abd`] + (p[`${k}Az`] > 80 && p[`${k}Abd`] < 40 ? swing : 0);
      const raise = THREE.MathUtils.clamp((abd - 50) * 0.27, 0, 30);
      a.clav.quaternion.setFromAxisAngle(Z, a.sign * raise * RAD);
      a.armQ.setFromAxisAngle(Y, -a.sign * p[`${k}Az`] * RAD)
        .multiply(_q.setFromAxisAngle(Z, a.sign * abd * RAD))
        .multiply(_q.setFromAxisAngle(Y, a.sign * p[`${k}Tw`] * RAD));
      a.foreQ.copy(a.armQ).multiply(_q.setFromAxisAngle(X, -p[`${k}El`] * RAD)).multiply(a.foreRest);
      a.armQ.multiply(a.armRest);
      a.arm.quaternion.copy(a.clav.quaternion).invert().multiply(a.armQ);
      a.fore.quaternion.copy(a.armQ).invert().multiply(a.foreQ);
      a.hand.rotation.set(-p[`${k}Wr`] * RAD, 0, 0);
    }

    // Legs: put the ankles where they belong and solve for the knees
    const moveX = speed > 0.01 ? velX / speed : 0;
    const moveZ = speed > 0.01 ? velZ / speed : 1;
    for (const leg of this.legs) {
      _ankle.copy(leg.ankle);
      _ankle.x += leg.sign * 0.06 * p.stance;
      // Walking: feet come together under the hips and move along the direction of travel
      const phase = (this.stride + (leg.sign > 0 ? 0 : 0.5)) % 1;
      let along;
      let lift = 0;
      let tip = p.heel;
      if (phase < 0.5) {
        along = 1 - phase * 4; // on the ground, passing backwards
        tip += g * Math.max(0, phase - 0.32) * 130;
      } else {
        const t = (phase - 0.5) * 2;
        along = -Math.cos(t * Math.PI);
        lift = Math.sin(t * Math.PI) * (0.07 + running * 0.16);
        tip += g * (Math.cos(t * Math.PI * 0.8) * 24 + running * 20 * (1 - t));
      }
      _ankle.x = THREE.MathUtils.lerp(_ankle.x, this.midX + leg.sign * 0.055 + moveX * along * reach, g);
      _ankle.z = THREE.MathUtils.lerp(_ankle.z, this.midZ + moveZ * along * reach, g);
      _ankle.y += lift * g + Math.sin(Math.max(0, tip) * RAD) * 0.07;

      _hip.copy(leg.thigh.position).applyQuaternion(b.hips.quaternion).add(b.hips.position);
      _dir.subVectors(_ankle, _hip);
      const d = Math.min(_dir.length(), (leg.l1 + leg.l2) * 0.9985);
      _dir.normalize();
      _bend.set(leg.sign * (0.08 + p.stance * 0.12), 0, 1).addScaledVector(_dir, -_bend.dot(_dir)).normalize();
      const cos = THREE.MathUtils.clamp((leg.l1 * leg.l1 + d * d - leg.l2 * leg.l2) / (2 * leg.l1 * d), -1, 1);
      _knee.copy(_hip).addScaledVector(_dir, cos * leg.l1).addScaledVector(_bend, Math.sqrt(1 - cos * cos) * leg.l1);
      _ankle.copy(_hip).addScaledVector(_dir, d);

      leg.q.setFromUnitVectors(leg.thighRest, _v.subVectors(_knee, _hip).normalize());
      leg.thigh.quaternion.copy(b.hips.quaternion).invert().multiply(leg.q);
      _q2.setFromUnitVectors(leg.shinRest, _v.subVectors(_ankle, _knee).normalize());
      leg.shin.quaternion.copy(leg.q).invert().multiply(_q2);
      leg.foot.quaternion.copy(_q2).invert().multiply(_q.setFromAxisAngle(X, tip * RAD));
    }

    // Flag pole: follows the hand, with a little lag that makes it swing
    const el = p.poleEl * RAD;
    const az = p.poleAz * RAD;
    _dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.poleDir.lerp(_dir, 1 - Math.exp(-16 * dt)).normalize();
  }
}
