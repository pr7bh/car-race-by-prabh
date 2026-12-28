import * as THREE from 'three';

// Plays motion-captured clips on the race starter. Two layers: whole-body movement (standing,
// walking) and, on top of it, hand signals that only move the body above the hips. On both layers a
// new clip fades in over whatever is playing. The head can follow a target.

const UPPER_BODY = ['spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'clavR', 'armR', 'foreR', 'handR'];
const HEAD_LIMIT = 1.1; // how far the head turns away from the chest, in radians

const { slerpFlat, multiplyQuaternionsFlat } = THREE.Quaternion;
const _hips = new THREE.Quaternion();
const _chest = new THREE.Quaternion();
const _neck = new THREE.Quaternion();
const _head = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _part = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3();

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// One recorded movement: joint rotations for every frame, at a constant frame rate
class Clip {
  constructor(animation, boneNames) {
    const { mode, speed = 0, travel = 0 } = animation.userData;
    this.mode = mode; // once | loop | pingpong
    this.speed = speed; // walking speed that keeps the feet from sliding
    this.travel = travel;
    const tracks = {};
    for (const track of animation.tracks) tracks[track.name] = track;
    const { times } = tracks['spine.quaternion'];
    this.frames = times.length;
    this.fps = Math.round((times.length - 1) / (times[times.length - 1] - times[0]));
    this.duration = (mode === 'loop' ? this.frames : this.frames - 1) / this.fps;
    this.hips = tracks['hips.position']?.values ?? null;
    this.stride = boneNames.length * 4;
    this.pose = new Float32Array(this.frames * this.stride);
    boneNames.forEach((name, i) => {
      const values = tracks[`${name}.quaternion`]?.values;
      for (let f = 0; f < this.frames; f++) {
        const at = f * this.stride + i * 4;
        if (values) this.pose.set(values.subarray(f * 4, f * 4 + 4), at);
        else this.pose[at + 3] = 1;
      }
    });
    // Keep the spine relative to the ground instead of the hips, so signals point where they
    // should no matter how the hips are turned
    const spine = boneNames.indexOf('spine') * 4;
    const hips = boneNames.indexOf('hips') * 4;
    for (let at = 0; at < this.pose.length; at += this.stride) {
      multiplyQuaternionsFlat(this.pose, at + spine, this.pose, at + hips, this.pose, at + spine);
    }
  }

  // Frame number for a time in seconds, with everything between two frames blended
  frameAt(time) {
    const last = this.frames - 1;
    const f = time * this.fps;
    if (this.mode === 'once') return THREE.MathUtils.clamp(f, 0, last);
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

  hipAt(time, axis) {
    const f = this.frameAt(time);
    const a = Math.floor(f) % this.frames;
    const b = this.mode === 'loop' ? (a + 1) % this.frames : Math.min(a + 1, this.frames - 1);
    return THREE.MathUtils.lerp(this.hips[a * 3 + axis], this.hips[b * 3 + axis], f - Math.floor(f));
  }
}

export class StarterRig {
  constructor(model, animations) {
    const byName = {};
    model.traverse((o) => { if (o.isBone) byName[o.name] = o; });
    this.names = Object.keys(byName);
    this.bones = this.names.map((name) => byName[name]);
    this.index = Object.fromEntries(this.names.map((name, i) => [name, i]));
    this.all = this.names.map((_, i) => i);
    this.upper = UPPER_BODY.map((name) => this.index[name]);
    this.clips = Object.fromEntries(animations.map((a) => [a.name, new Clip(a, this.names)]));

    this.pose = new Float32Array(this.names.length * 4);
    this.layerPose = new Float32Array(this.names.length * 4);
    this.hip = new THREE.Vector3();
    this.body = [];
    this.signals = [];
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.lookWeight = 0;
    this.move('stand', { fade: 0 });
  }

  // Whole-body movement
  move(name, options) {
    return this.#play(this.body, name, options);
  }

  // Hand signal above the hips, or null to let the arms follow the body movement again
  signal(name, options) {
    return this.#play(this.signals, name, options);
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

  // `yaw`, `pitch`: direction to look in as seen by her, `attention`: 0 = as recorded, 1 = right at it
  update(dt, { yaw = 0, pitch = 0, attention = 0 } = {}) {
    const { pose, layerPose, index } = this;
    this.#advance(this.body, dt);
    this.#advance(this.signals, dt);

    this.body.forEach((layer, i) => {
      const w = i === 0 ? 1 : THREE.MathUtils.smoothstep(layer.weight, 0, 1);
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
        const w = THREE.MathUtils.smoothstep(layer.weight, 0, 1);
        const source = layer.clip ? layerPose : basePose;
        if (layer.clip) layer.clip.sample(layer.time, this.upper, layerPose);
        for (const b of this.upper) slerpFlat(pose, b * 4, pose, b * 4, source, b * 4, w);
      }
      if (this.signals.length === 1 && !this.signals[0].clip) this.signals.length = 0;
    }

    this.bones.forEach((bone, i) => bone.quaternion.fromArray(pose, i * 4));
    const spine = this.bones[index.spine].quaternion;
    const chest = this.bones[index.chest].quaternion;
    const neck = this.bones[index.neck].quaternion;
    const head = this.bones[index.head].quaternion;
    this.bones[index.hips].position.copy(this.hip);

    // Turn the head: add the missing angle, a part of it in the neck
    const ease = 1 - Math.exp(-6 * dt);
    this.lookYaw += wrapAngle(yaw - this.lookYaw) * ease;
    this.lookPitch += (pitch - this.lookPitch) * ease;
    this.lookWeight += (attention - this.lookWeight) * (1 - Math.exp(-4 * dt));
    _chest.multiplyQuaternions(spine, chest);
    _neck.multiplyQuaternions(_chest, neck);
    _head.multiplyQuaternions(_neck, head);
    if (this.lookWeight > 0.01) {
      _v.set(0, 0, 1).applyQuaternion(_chest);
      const chestYaw = Math.atan2(_v.x, _v.z);
      _v.set(0, 0, 1).applyQuaternion(_head);
      const headYaw = Math.atan2(_v.x, _v.z);
      const headPitch = Math.asin(THREE.MathUtils.clamp(-_v.y, -1, 1));
      const goal = chestYaw + THREE.MathUtils.clamp(wrapAngle(this.lookYaw - chestYaw), -HEAD_LIMIT, HEAD_LIMIT);
      const dYaw = wrapAngle(goal - headYaw) * this.lookWeight;
      const dPitch = THREE.MathUtils.clamp(this.lookPitch - headPitch, -0.5, 0.5) * this.lookWeight;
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

    // Back from "relative to the ground" to "relative to the hips"
    _hips.copy(this.bones[index.hips].quaternion).invert();
    spine.premultiply(_hips);
  }

  // Distance still to go at this point of a clip that walks to a mark
  distanceLeft(name, time) {
    return -this.clips[name].hipAt(time, 2);
  }
}
