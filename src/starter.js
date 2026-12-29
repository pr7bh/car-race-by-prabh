import * as THREE from 'three';

// Plays motion-captured clips on the race starter. Whole-body movement (standing, walking) comes
// first. On top of it: hand signals that only move the body above the hips, the arm that carries the
// flag, her gaze, her fingers and her hair. A new clip fades in over whatever is playing.

// The joints moved by the recordings, parents first
const BODY = [
  'hips', 'spine', 'belly', 'chest', 'neck', 'head',
  'clavR', 'armR', 'foreR', 'handR', 'clavL', 'armL', 'foreL', 'handL',
  'thighR', 'shinR', 'footR', 'toeR', 'thighL', 'shinL', 'footL', 'toeL',
];
const UPPER_BODY = BODY.slice(1, 14);
const FLAG_ARM = ['clavR', 'armR', 'foreR', 'handR'];

const HEAD_LIMIT = 1.1; // how far the head turns away from the chest, in radians
const TWIST_LIMIT = 1.5; // how far the forearm turns about itself
const WRIST_LIMIT = 0.6; // how far the wrist bends to aim the flag pole
const HAIR_LIMIT = 0.75; // how far the hair swings away from the head

// Left hand resting on the hip (in the space of the hips): the wrist, where the fingers and the palm
// point, and the side the elbow sticks out to
const HIP_HAND = { wrist: [0.23, 0.1, -0.042], fingers: [-0.3, -0.42, 0.86], palm: [-0.93, -0.12, -0.34], elbow: [0.85, 0.1, -0.6] };

// Loose hair: joints and tips of each strand (in the space of the head bone, at rest)
const STRANDS = [
  { bones: ['hairB1', 'hairB2'], tip: [0, -0.085, -0.007] },
  { bones: ['hairR1', 'hairR2'], tip: [-0.002, -0.072, 0.004] },
  { bones: ['hairL1', 'hairL2'], tip: [0.002, -0.072, 0.004] },
];
// Shoulders and back, which the hair can't pass through: from, to (in the space of the chest), radius
const HAIR_STOPS = [
  { a: [-0.03, 0.272, -0.012], b: [-0.17, 0.235, 0.008], r: 0.058 },
  { a: [0.03, 0.272, -0.012], b: [0.17, 0.235, 0.008], r: 0.058 },
  { a: [0, 0.26, 0], b: [0, 0, 0.005], r: 0.088 },
];

// Soft shadow under each shoe (width and length, in her own units), and how high the ball of the foot is
// while the shoe stands on the ground
const STEP = { width: 0.21, length: 0.37, rest: 0.038 };

const { slerpFlat, multiplyQuaternionsFlat } = THREE.Quaternion;
const { clamp, smoothstep } = THREE.MathUtils;
const _hips = new THREE.Quaternion();
const _chest = new THREE.Quaternion();
const _neck = new THREE.Quaternion();
const _head = new THREE.Quaternion();
const _fore = new THREE.Quaternion();
const _hand = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _part = new THREE.Quaternion();
const _bend = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _joint = new THREE.Vector3();
const _point = new THREE.Vector3();
const _chestPos = new THREE.Vector3();
const _headPos = new THREE.Vector3();
const _hipsPos = new THREE.Vector3();
const _shoulder = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _upper = new THREE.Quaternion();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _identity = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerp = THREE.MathUtils.lerp;

// How far `q` turns about `axis`, in radians
const twistOf = (q, axis) => {
  const d = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  return q.w < 0 ? 2 * Math.atan2(-d, -q.w) : 2 * Math.atan2(d, q.w);
};

// Rotation that brings the y axis to `along` and the x axis towards `across`
const frame = (along, across, target) => {
  _y.copy(along).normalize();
  _x.copy(across).projectOnPlane(_y).normalize();
  return target.setFromRotationMatrix(_basis.makeBasis(_x, _y, _z.crossVectors(_x, _y)));
};

// Moves `p` out of the capsule from `a` to `b`
const pushOut = (p, a, b, radius) => {
  _to.subVectors(b, a);
  const t = clamp(_from.subVectors(p, a).dot(_to) / _to.lengthSq(), 0, 1);
  _from.addScaledVector(_to, -t);
  const distance = _from.length();
  if (distance < radius && distance > 1e-5) p.addScaledVector(_from, (radius - distance) / distance);
};

let stepTexture = null;
function getStepTexture() {
  if (stepTexture) return stepTexture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2) / (size / 2);
    data[i * 4 + 3] = 255 * (1 - smoothstep(r, 0.18, 1));
  }
  stepTexture = new THREE.DataTexture(data, size, size);
  stepTexture.minFilter = stepTexture.magFilter = THREE.LinearFilter;
  stepTexture.needsUpdate = true;
  stepTexture.userData.shared = true;
  return stepTexture;
}

// One recorded movement: joint rotations for every frame, at a constant frame rate
class Clip {
  constructor(animation) {
    this.info = animation.userData;
    const { mode, speed = 0, travel = 0, yaw = null } = this.info;
    this.mode = mode; // once | loop | pingpong
    this.speed = speed; // walking speed that keeps the feet from sliding
    this.travel = travel;
    this.yaw = yaw; // rotation of the whole body while turning, in radians for every frame
    const tracks = {};
    for (const track of animation.tracks) tracks[track.name] = track;
    const { times } = tracks['spine.quaternion'];
    this.frames = times.length;
    this.fps = Math.round((times.length - 1) / (times[times.length - 1] - times[0]));
    this.duration = (mode === 'loop' ? this.frames : this.frames - 1) / this.fps;
    this.hips = tracks['hips.position']?.values ?? null;
    this.stride = BODY.length * 4;
    this.pose = new Float32Array(this.frames * this.stride);
    BODY.forEach((name, i) => {
      const values = tracks[`${name}.quaternion`]?.values;
      for (let f = 0; f < this.frames; f++) {
        const at = f * this.stride + i * 4;
        if (values) this.pose.set(values.subarray(f * 4, f * 4 + 4), at);
        else this.pose[at + 3] = 1;
      }
    });
    // Keep the spine relative to the ground instead of the hips, so signals point where they
    // should no matter how the hips are turned
    for (let at = 0; at < this.pose.length; at += this.stride) {
      multiplyQuaternionsFlat(this.pose, at + 4, this.pose, at, this.pose, at + 4);
    }
  }

  // Frame number for a time in seconds, with everything between two frames blended
  frameAt(time) {
    const last = this.frames - 1;
    const f = time * this.fps;
    if (this.mode === 'once') return clamp(f, 0, last);
    if (this.mode === 'pingpong') return THREE.MathUtils.pingpong(f, last);
    return THREE.MathUtils.euclideanModulo(f, this.frames);
  }

  sample(time, bones, pose) {
    const f = this.frameAt(time);
    const a = Math.floor(f) % this.frames;
    const b = this.mode === 'loop' ? (a + 1) % this.frames : Math.min(a + 1, this.frames - 1);
    for (const i of bones) {
      slerpFlat(pose, i * 4, this.pose, a * this.stride + i * 4, this.pose, b * this.stride + i * 4, f - Math.floor(f));
    }
  }

  yawAt(time) {
    const f = this.frameAt(time);
    const a = Math.floor(f);
    return lerp(this.yaw[a], this.yaw[Math.min(a + 1, this.frames - 1)], f - a);
  }

  hipAt(time, axis) {
    const f = this.frameAt(time);
    const a = Math.floor(f) % this.frames;
    const b = this.mode === 'loop' ? (a + 1) % this.frames : Math.min(a + 1, this.frames - 1);
    return lerp(this.hips[a * 3 + axis], this.hips[b * 3 + axis], f - Math.floor(f));
  }
}

export class StarterRig {
  constructor(model, animations) {
    const bone = {};
    model.traverse((o) => { if (o.isBone) bone[o.name] = o; });
    this.bone = bone;
    this.bones = BODY.map((name) => bone[name]);
    this.all = BODY.map((_, i) => i);
    this.upper = UPPER_BODY.map((name) => BODY.indexOf(name));
    this.clips = Object.fromEntries(animations.map((a) => [a.name, new Clip(a)]));

    this.pose = new Float32Array(BODY.length * 4);
    this.layerPose = new Float32Array(BODY.length * 4);
    this.hip = new THREE.Vector3();
    this.body = [];
    this.signals = [];
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.lookWeight = 0;

    // The hand that holds the pole, and the pose of the arm while it only carries the flag
    const { poses, grip, pole, carry } = model.userData.hands;
    this.grip = new THREE.Vector3().fromArray(grip);
    this.poleAxis = new THREE.Vector3().fromArray(pole);
    this.carryPose = carry.map((q) => new THREE.Quaternion().fromArray(q));
    this.carry = 1;
    this.poleAim = new THREE.Vector3(-0.26, 0.95, 0.16).normalize();
    this.poleTwist = 0;

    // Fingers: the right hand stays closed around the pole, the left one changes its pose
    this.handPoses = Object.fromEntries(Object.entries(poses).map(([name, q]) => [name, q.map((v) => new THREE.Quaternion().fromArray(v))]));
    const fingers = (side) => [1, 2, 3, 4, 5].flatMap((f) => [1, 2, 3].map((j) => bone[`f${f}${j}${side}`]));
    fingers('R').forEach((b, i) => b.quaternion.copy(this.handPoses.fistR[i]));
    this.leftFingers = fingers('L');
    this.leftHand = 'restL';
    this.leftHandTime = 0; // since the last change
    this.leftFingers.forEach((b, i) => b.quaternion.copy(this.handPoses.restL[i]));

    // Direction of each limb at rest
    this.limb = {};
    for (const [from, to] of [['arm', 'fore'], ['fore', 'hand'], ['thigh', 'shin']]) {
      for (const side of 'RL') this.limb[from + side] = bone[to + side].position.clone().normalize();
    }

    // Left arm and hand for resting on the hip
    const armL = bone.foreL.position;
    const foreL = bone.handL.position;
    const elbowAxis = new THREE.Vector3().crossVectors(armL, foreL);
    this.armRest = frame(armL, elbowAxis, new THREE.Quaternion()).invert();
    this.foreRest = frame(foreL, elbowAxis, new THREE.Quaternion()).invert();
    const { fingers: along, palm } = model.userData.hands.left;
    const v3 = (a) => new THREE.Vector3().fromArray(a);
    this.hipHand = frame(v3(HIP_HAND.fingers), v3(HIP_HAND.palm), new THREE.Quaternion())
      .multiply(frame(v3(along), v3(palm), new THREE.Quaternion()).invert());
    this.hipWrist = v3(HIP_HAND.wrist);
    this.hipElbow = v3(HIP_HAND.elbow);
    this.handOnHip = 0;

    const chestRest = new THREE.Vector3();
    for (const b of [bone.neck, bone.head]) chestRest.add(b.position);
    this.strands = STRANDS.map(({ bones: names, tip }) => {
      const [first, second] = names.map((name) => bone[name]);
      const parts = [second.position.clone(), new THREE.Vector3().fromArray(tip)].map((rest) => ({
        rest: rest.clone().normalize(), length: rest.length(), dir: rest.clone().normalize(), speed: new THREE.Vector3(), radius: [],
      }));
      // At rest some hair lies on the shoulders, so it may stay that close to them
      _point.copy(chestRest).add(first.position);
      for (const part of parts) {
        _point.addScaledVector(part.rest, part.length);
        part.radius = HAIR_STOPS.map(({ a, b, r }) => {
          const segment = new THREE.Line3(new THREE.Vector3(...a), new THREE.Vector3(...b));
          return Math.min(r, segment.closestPointToPoint(_point, true, _v).distanceTo(_point));
        });
      }
      return { bones: [first, second], root: first.position.clone(), parts };
    });
    this.hairStops = HAIR_STOPS.map(({ a, b }) => ({ a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), from: new THREE.Vector3(), to: new THREE.Vector3() }));

    // Heels are far too thin for a shadow map
    this.steps = ['R', 'L'].map((side) => {
      const shade = new THREE.Mesh(
        new THREE.PlaneGeometry(STEP.width, STEP.length).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: getStepTexture(), color: 0x000000, transparent: true, depthWrite: false })
      );
      shade.renderOrder = 1;
      model.add(shade);
      return { shade, joints: ['thigh', 'shin', 'foot', 'toe'].map((name) => bone[name + side]) };
    });

    this.move('stand', { fade: 0 });
    this.jump = true;
  }

  // Take on the next pose at once, for a cut to another place
  cut() {
    this.jump = true;
  }

  // How much of a change to make in this frame
  #ease(rate, dt) {
    return this.jump ? 1 : 1 - Math.exp(-rate * dt);
  }

  // Whole-body movement
  move(name, options) {
    return this.#play(this.body, name, options);
  }

  // Hand signal above the hips, or null to let the arms follow the body movement again
  signal(name, options) {
    return this.#play(this.signals, name, options);
  }

  // Whether the recording that plays has her hands on the hips right now
  get handsOnHips() {
    const { clip, time } = this.body[this.body.length - 1];
    const range = clip.info.hands;
    if (!range || this.signals.length) return false;
    const t = THREE.MathUtils.euclideanModulo(time, clip.duration);
    return t > range[0] && t < range[1];
  }

  // Pose of the free hand: rest | point | open | hip | fist
  fingers(name) {
    if (this.leftHand === `${name}L`) return;
    this.leftHand = `${name}L`;
    this.leftHandTime = 0;
  }

  // Fades in a clip unless it is already the current one. `rate` may change while it plays.
  #play(stack, name, { fade = 0.3, rate = 1, from = 0, restart = false } = {}) {
    const top = stack[stack.length - 1];
    if (!restart && (top ? top.name === name : name === null)) {
      if (top) top.rate = rate;
      return top;
    }
    const layer = { name, clip: name ? this.clips[name] : null, time: from, rate, weight: fade > 0 ? 0 : 1, fade };
    stack.push(layer);
    return layer;
  }

  #advance(stack, dt) {
    for (const layer of stack) {
      layer.time += dt * layer.rate;
      if (layer.weight < 1) layer.weight = Math.min(1, layer.weight + dt / layer.fade);
    }
    // Everything below a fully visible layer is hidden
    let bottom = stack.length - 1;
    while (bottom > 0 && stack[bottom].weight < 1) bottom--;
    if (bottom > 0) stack.splice(0, bottom);
  }

  // Directions are as seen by her (x: her left, y: up, z: ahead).
  // `yaw`, `pitch`: where to look, `attention`: 0 = as recorded, 1 = right at it
  // `carry`: 1 = the right arm just carries the flag, 0 = it moves as recorded
  // `pole`: where the flag pole should point
  // `wind`: air rushing past her, `spin`: how much she turned since the last frame
  update(dt, { yaw = 0, pitch = 0, attention = 0, carry = 1, pole = UP, wind = null, spin = 0 } = {}) {
    const { pose, layerPose, bone } = this;
    this.#advance(this.body, dt);
    this.#advance(this.signals, dt);

    this.body.forEach((layer, i) => {
      const w = i === 0 ? 1 : smoothstep(layer.weight, 0, 1);
      const { clip, time } = layer;
      clip.sample(time, this.all, layerPose);
      for (const b of this.all) slerpFlat(pose, b * 4, pose, b * 4, layerPose, b * 4, w);
      _v.set(clip.hipAt(time, 0), clip.hipAt(time, 1), clip.travel ? 0 : clip.hipAt(time, 2));
      this.hip.lerp(_v, w);
    });

    if (this.signals.length) {
      const basePose = (this.basePose ??= new Float32Array(pose.length));
      basePose.set(pose);
      for (const layer of this.signals) {
        const w = smoothstep(layer.weight, 0, 1);
        const source = layer.clip ? layerPose : basePose;
        if (layer.clip) layer.clip.sample(layer.time, this.upper, layerPose);
        for (const b of this.upper) slerpFlat(pose, b * 4, pose, b * 4, source, b * 4, w);
      }
      if (this.signals.length === 1 && !this.signals[0].clip) this.signals.length = 0;
    }

    this.bones.forEach((b, i) => b.quaternion.fromArray(pose, i * 4));
    bone.hips.position.copy(this.hip);

    this.carry += (carry - this.carry) * this.#ease(9, dt);
    if (this.carry > 0.01) {
      // Some of the recorded swing stays in the arm
      const w = 0.86 * smoothstep(this.carry, 0, 1);
      FLAG_ARM.forEach((name, i) => bone[name].quaternion.slerp(this.carryPose[i], w));
    }

    _chest.multiplyQuaternions(bone.spine.quaternion, bone.belly.quaternion).multiply(bone.chest.quaternion);
    _chestPos.copy(bone.spine.position).applyQuaternion(bone.hips.quaternion).add(this.hip);
    _chestPos.add(_v.copy(bone.belly.position).applyQuaternion(bone.spine.quaternion));
    _part.multiplyQuaternions(bone.spine.quaternion, bone.belly.quaternion);
    _chestPos.add(_v.copy(bone.chest.position).applyQuaternion(_part));
    this.#look(dt, yaw, pitch, attention);
    this.#aimPole(dt, pole);
    this.#restHandOnHip(dt);
    this.#moveFingers(dt);
    this.#swingHair(dt, wind, spin);

    // Back from "relative to the ground" to "relative to the hips"
    bone.spine.quaternion.premultiply(_hips.copy(bone.hips.quaternion).invert());
    this.#spreadTwist();
    this.#shadeSteps();
    this.jump = false;
  }

  // The shadow under a shoe follows it and fades as the foot leaves the ground
  #shadeSteps() {
    for (const { shade, joints } of this.steps) {
      _part.copy(this.bone.hips.quaternion);
      _joint.copy(this.hip);
      for (const joint of joints) {
        _point.copy(_joint);
        _joint.add(_v.copy(joint.position).applyQuaternion(_part));
        _part.multiply(joint.quaternion);
      }
      // Now `_point` is the ankle and `_joint` the ball of the foot
      shade.position.set((_point.x + _joint.x) / 2, 0.002, (_point.z + _joint.z) / 2);
      shade.rotation.y = Math.atan2(_joint.x - _point.x, _joint.z - _point.z);
      shade.material.opacity = 0.7 * (1 - smoothstep(_joint.y, STEP.rest, STEP.rest + 0.1));
    }
  }

  // Turn the head: add the missing angle, a part of it in the neck
  #look(dt, yaw, pitch, attention) {
    const neck = this.bone.neck.quaternion;
    const head = this.bone.head.quaternion;
    const ease = this.#ease(6, dt);
    this.lookYaw += wrapAngle(yaw - this.lookYaw) * ease;
    this.lookPitch += (pitch - this.lookPitch) * ease;
    this.lookWeight += (attention - this.lookWeight) * this.#ease(4, dt);
    _neck.multiplyQuaternions(_chest, neck);
    _head.multiplyQuaternions(_neck, head);
    if (this.lookWeight <= 0.01) return;
    _v.set(0, 0, 1).applyQuaternion(_chest);
    const chestYaw = Math.atan2(_v.x, _v.z);
    _v.set(0, 0, 1).applyQuaternion(_head);
    const headYaw = Math.atan2(_v.x, _v.z);
    const headPitch = Math.asin(clamp(-_v.y, -1, 1));
    const goal = chestYaw + clamp(wrapAngle(this.lookYaw - chestYaw), -HEAD_LIMIT, HEAD_LIMIT);
    const dYaw = wrapAngle(goal - headYaw) * this.lookWeight;
    const dPitch = clamp(this.lookPitch - headPitch, -0.5, 0.5) * this.lookWeight;
    const turned = (amount, target) => {
      // Rotate about the vertical, then nod about her own left-right axis
      _turn.setFromEuler(_euler.set(0, headYaw + dYaw * amount, 0));
      _part.setFromEuler(_euler.set(dPitch * amount, 0, 0));
      _turn.multiply(_part).multiply(_part.setFromEuler(_euler.set(0, -headYaw, 0)));
      target.premultiply(_turn);
    };
    turned(0.45, _neck);
    turned(1, _head);
    neck.copy(_chest).invert().multiply(_neck);
    head.copy(_neck).invert().multiply(_head);
  }

  // Turn the forearm and bend the wrist until the pole points where it should, as far as they go
  #aimPole(dt, pole) {
    const { bone, poleAim } = this;
    poleAim.lerp(pole, this.#ease(11, dt)).normalize();
    const fore = bone.foreR.quaternion;
    const hand = bone.handR.quaternion;
    const axis = this.limb.foreR;
    _part.multiplyQuaternions(_chest, bone.clavR.quaternion).multiply(bone.armR.quaternion);
    _fore.multiplyQuaternions(_part, fore);
    _hand.multiplyQuaternions(_fore, hand);

    _axis.copy(axis).applyQuaternion(_fore);
    _from.copy(this.poleAxis).applyQuaternion(_hand).projectOnPlane(_axis);
    _to.copy(poleAim).projectOnPlane(_axis);
    const reach = smoothstep(_to.length(), 0.1, 0.45); // no way to tell when it lies along the arm
    let twist = Math.atan2(_v.crossVectors(_from, _to).dot(_axis), _from.dot(_to));
    const recorded = twistOf(fore, axis);
    twist = clamp(recorded + twist, -TWIST_LIMIT, TWIST_LIMIT) - recorded;
    this.poleTwist += (twist - this.poleTwist) * this.#ease(16, dt) * reach;
    fore.multiply(_turn.setFromAxisAngle(axis, this.poleTwist));

    _fore.multiplyQuaternions(_part, fore);
    _hand.multiplyQuaternions(_fore, hand);
    _from.copy(this.poleAxis).applyQuaternion(_hand);
    const angle = _from.angleTo(poleAim);
    if (angle > 1e-3) {
      _turn.setFromUnitVectors(_from, poleAim);
      _bend.copy(_identity).slerp(_turn, Math.min(1, WRIST_LIMIT / angle));
      hand.copy(_fore.invert()).multiply(_bend).multiply(_hand);
    }
  }

  // Bend the left arm so that the hand lies on the hip, no matter how hips and chest are turned
  #restHandOnHip(dt) {
    this.handOnHip += ((this.leftHand === 'hipL' ? 1 : 0) - this.handOnHip) * this.#ease(7, dt);
    if (this.handOnHip < 0.01) return;
    const { bone } = this;
    const w = smoothstep(this.handOnHip, 0, 1);
    _shoulder.copy(bone.clavL.position).applyQuaternion(_chest).add(_chestPos);
    _part.multiplyQuaternions(_chest, bone.clavL.quaternion);
    _shoulder.add(_v.copy(bone.armL.position).applyQuaternion(_part));
    _hipsPos.copy(this.hipWrist).applyQuaternion(bone.hips.quaternion).add(this.hip);
    const upper = bone.foreL.position.length();
    const lower = bone.handL.position.length();
    _axis.subVectors(_hipsPos, _shoulder);
    const reach = Math.min(_axis.length(), (upper + lower) * 0.995);
    _axis.normalize();
    const along = (upper * upper + reach * reach - lower * lower) / (2 * reach);
    _elbow.copy(this.hipElbow).applyQuaternion(bone.hips.quaternion).projectOnPlane(_axis).normalize();
    _elbow.multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along))).addScaledVector(_axis, along); // from the shoulder
    _from.copy(_axis).multiplyScalar(reach).sub(_elbow); // from the elbow to the wrist
    _to.crossVectors(_elbow, _from);

    frame(_elbow, _to, _upper).multiply(this.armRest);
    frame(_from, _to, _fore).multiply(this.foreRest);
    _hand.multiplyQuaternions(bone.hips.quaternion, this.hipHand);
    // Most of the turn of the hand happens in the forearm
    const twist = twistOf(_turn.copy(_fore).invert().multiply(_hand), this.limb.foreL);
    _fore.multiply(_turn.setFromAxisAngle(this.limb.foreL, twist * 0.88));
    bone.armL.quaternion.slerp(_part.invert().multiply(_upper), w);
    bone.foreL.quaternion.slerp(_upper.invert().multiply(_fore), w);
    bone.handL.quaternion.slerp(_fore.invert().multiply(_hand), w);
  }

  #moveFingers(dt) {
    if (this.leftHandTime > 1.2) return;
    this.leftHandTime += dt;
    const ease = this.#ease(9, dt);
    const goal = this.handPoses[this.leftHand];
    this.leftFingers.forEach((b, i) => b.quaternion.slerp(goal[i], ease));
  }

  // Skin twists gradually along a limb: extra joints take back a part of each twist
  #spreadTwist() {
    const { bone, limb } = this;
    const untwist = (name, helper, amount) => {
      bone[helper].quaternion.setFromAxisAngle(limb[name], -twistOf(bone[name].quaternion, limb[name]) * amount);
    };
    for (const side of 'RL') {
      untwist(`arm${side}`, `armU${side}`, 0.9);
      untwist(`fore${side}`, `foreU${side}`, 0.85);
      untwist(`thigh${side}`, `thighU${side}`, 0.8);
      // The shoulder follows half of the arm's swing
      const arm = bone[`arm${side}`].quaternion;
      _turn.setFromAxisAngle(limb[`arm${side}`], -twistOf(arm, limb[`arm${side}`]));
      bone[`delt${side}`].quaternion.copy(_identity).slerp(_part.multiplyQuaternions(arm, _turn), 0.5);
    }
  }

  // Every strand is a pendulum of two parts. It hangs down, turns with the head, gets carried away by
  // the wind and slides over the shoulders. Expects the chest and the head in _chest, _chestPos, _head.
  #swingHair(dt, wind, spin) {
    const { bone } = this;
    const h = Math.min(dt, 1 / 30);
    _headPos.copy(bone.neck.position).applyQuaternion(_chest).add(_chestPos);
    _headPos.add(_v.copy(bone.head.position).applyQuaternion(_neck));
    for (const stop of this.hairStops) {
      stop.from.copy(stop.a).applyQuaternion(_chest).add(_chestPos);
      stop.to.copy(stop.b).applyQuaternion(_chest).add(_chestPos);
    }

    _v.set(0, 0, 1).applyQuaternion(_head);
    _turn.setFromEuler(_euler.set(0, Math.atan2(_v.x, _v.z), 0)); // it doesn't nod or tilt with the head
    _hips.copy(_head).invert();
    for (const strand of this.strands) {
      _joint.copy(strand.root).applyQuaternion(_head).add(_headPos);
      _hand.copy(_hips);
      strand.parts.forEach((part, i) => {
        const { dir, speed } = part;
        if (spin) {
          dir.applyAxisAngle(UP, -spin);
          speed.applyAxisAngle(UP, -spin);
        }
        _to.copy(part.rest).applyQuaternion(_turn);
        if (this.jump) {
          dir.copy(_to);
          speed.set(0, 0, 0);
        }
        _axis.copy(_to);
        if (wind) _axis.addScaledVector(wind, i === 0 ? 0.045 : 0.085);
        _axis.normalize().sub(dir);
        speed.addScaledVector(_axis, (i === 0 ? 130 : 85) * h).multiplyScalar(Math.exp((i === 0 ? -8.5 : -6.5) * h));
        dir.addScaledVector(speed, h).normalize();
        // Not further from the shape of the head than hair would go
        _axis.copy(part.rest).applyQuaternion(_head);
        const away = _axis.angleTo(dir);
        const limit = i === 0 ? HAIR_LIMIT : HAIR_LIMIT * 1.5;
        if (away > limit) dir.lerpVectors(_axis, dir, limit / away).normalize();

        _point.copy(_joint).addScaledVector(dir, part.length);
        const stops = this.hairStops;
        _fore.copy(_turn); // keep: pushOut uses the shared vectors
        _v.copy(_to);
        for (let s = 0; s < stops.length; s++) pushOut(_point, stops[s].from, stops[s].to, part.radius[s]);
        dir.subVectors(_point, _joint).normalize();
        _joint.addScaledVector(dir, part.length);

        // From the direction it would hang in to the one it has
        _part.setFromUnitVectors(_v, dir).multiply(_fore);
        strand.bones[i].quaternion.multiplyQuaternions(_hand, _part);
        _hand.copy(_part).invert();
      });
    }
  }

  // Where the pole in her right hand is held and where it points, in world space
  gripPole(position, direction) {
    const hand = this.bone.handR;
    hand.updateWorldMatrix(true, false);
    position.copy(this.grip).applyMatrix4(hand.matrixWorld);
    direction.copy(this.poleAxis).transformDirection(hand.matrixWorld);
  }

  // Distance still to go at this point of a clip that walks to a mark
  distanceLeft(name, time) {
    return -this.clips[name].hipAt(time, 2);
  }
}
