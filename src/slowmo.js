import * as THREE from 'three';

// The big moments in slow motion: the finish line and a heavy crash. Time nearly stands still while the camera
// swings around the car.

const { clamp, degToRad, lerp, radToDeg, smoothstep } = THREE.MathUtils;

// Times in real seconds. `pace`: how fast time goes by, `hold`: until it speeds up again, `turn`: how far around the
// car the camera goes, `far`, `height`: where it ends up, in meters.
const SCENES = {
  crash: { pace: 0.1, hold: 0.85, length: 1.4, turn: 112, far: 6.6, height: 1.5, fov: 52, returns: true },
  finish: { pace: 0.13, hold: 2.3, length: 2.8, turn: 148, far: 6.8, height: 1.05, fov: 46, returns: false },
};
const REST = 9; // seconds until the next crash gets one
const LIFT = 2.4; // meters higher, to look over the roofs

const _spot = new THREE.Vector3();

// A point beside the car: `angle` from right behind it, positive to the right
function around(player, angle, far, height, target) {
  const a = player.yaw + Math.PI - angle;
  return target.set(player.pos.x + Math.sin(a) * far, player.pos.y + height, player.pos.z + Math.cos(a) * far);
}

// How far behind the barrier a point is
const outside = (track, player, p) => Math.max(0, track.query(p.x, p.z, player.trackIndex).absLateral - track.barrierOffset + 1);

// How far a car is from the line between two points
function offLine(car, from, to) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const t = clamp(((car.x - from.x) * dx + (car.z - from.z) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(from.x + dx * t - car.x, from.z + dz * t - car.z);
}

export class SlowMotion {
  constructor() {
    this.stop();
    this.rest = 0;
  }

  get on() {
    return this.scene !== null;
  }

  // `cars`: everybody on the road, `other`: the one that was hit, if any. Returns false if there was one only a moment ago.
  start(name, player, track, cars, other = null) {
    if (name === 'crash' && (this.on || this.rest > 0)) return false;
    this.scene = SCENES[name];
    this.time = 0;
    this.other = other;
    // To the side with more room, where no other car hides the player's
    const { turn, far, height } = this.scene;
    const [right, left] = [1, -1].map((side) => {
      let hidden = 0;
      let cramped = 0;
      for (const way of [0.4, 0.7, 1]) {
        around(player, degToRad(turn) * side * way, far, height, _spot);
        cramped += outside(track, player, _spot);
        for (const car of cars) if (car !== player) hidden += Math.max(0, 2.8 - offLine(car.pos, player.pos, _spot));
      }
      return { side, hidden, trouble: hidden * 2 + cramped };
    });
    const best = right.trouble < left.trouble || (right.trouble === left.trouble && Math.random() < 0.5) ? right : left;
    this.side = best.side;
    this.lift = best.hidden > 0.5 ? LIFT : 0;
    return true;
  }

  // On to the end
  skip() {
    this.time = Math.max(this.time, this.scene.hold);
  }

  // Seconds until time speeds up again
  get left() {
    return this.scene ? this.scene.hold - this.time : 0;
  }

  stop() {
    this.scene = null;
    this.other = null;
    this.time = 0;
  }

  // Real seconds. Returns true when a scene has just ended.
  update(dt) {
    this.rest -= dt;
    if (!this.scene) return false;
    this.time += dt;
    if (this.time < this.scene.length) return false;
    this.stop();
    this.rest = REST;
    return true;
  }

  // How fast time goes by right now
  get pace() {
    if (!this.scene) return 1;
    const { pace, hold, length, returns } = this.scene;
    if (returns && this.time < 0.05) return 0.02; // the hit itself
    return Math.max(lerp(pace, 1, smoothstep(this.time, hold, length)), returns ? 0 : lerp(1, pace, smoothstep(this.time, 0, 0.16)));
  }

  // How much of the look of a film there is, 0..1
  get film() {
    return this.scene ? smoothstep(this.time, 0, 0.18) * (1 - smoothstep(this.time, this.scene.hold, this.scene.length)) : 0;
  }

  // Moves the camera from where it would be to where it should be. Returns the field of view.
  swing(eye, look, fov, { player, track, aspect, inside }) {
    const { hold, length, turn, far, height, returns } = this.scene;
    const { time, side } = this;
    let way = smoothstep(time, 0, returns ? hold * 0.8 : hold);
    let share = smoothstep(time, 0, returns ? 0.45 : 0.9);
    if (returns) {
      const back = 1 - smoothstep(time, hold - 0.05, length);
      way *= back;
      share *= back;
    }

    // From the driver's view it cuts to a place behind the car first
    if (inside) around(player, 0, 9.4, 3.4, eye);
    const dx = eye.x - player.pos.x;
    const dz = eye.z - player.pos.z;
    let angle = player.yaw + Math.PI - Math.atan2(dx, dz);
    angle = Math.atan2(Math.sin(angle), Math.cos(angle));
    const distance = lerp(Math.hypot(dx, dz), far, share);
    const up = lerp(eye.y - player.pos.y, height + this.lift, share);
    around(player, lerp(angle, degToRad(turn) * side, way), distance, up, eye);

    // It stays on this side of the barrier, and above the road
    const q = track.query(eye.x, eye.z, player.trackIndex);
    const limit = track.barrierOffset - 0.9;
    const over = clamp(q.lateral, -limit, limit) - q.lateral;
    eye.x += q.right.x * over;
    eye.z += q.right.z * over;
    eye.y = Math.max(eye.y, q.elevation + 0.55);

    _spot.set(player.pos.x, player.pos.y + 0.75, player.pos.z);
    if (this.other) _spot.lerp(this.other.pos, 0.3).setY(player.pos.y + 0.75);
    look.lerp(_spot, share);

    // Upright screens are narrow: the whole car has to fit in
    const wide = aspect < 1.2 ? radToDeg(2 * Math.atan((Math.tan(degToRad(this.scene.fov / 2)) * 1.2) / aspect)) : this.scene.fov;
    return lerp(fov, wide, share);
  }
}
