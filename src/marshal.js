import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadMarshal } from './assets.js';
import { StarterRig } from './starter.js';
import { createCheckerTexture } from './textures.js';

// The race starter ("Blonde Woman In Jeans" by Grauwolf, CC-BY-4.0, simplified, rigged and dressed
// in a racing jacket, moved by motion capture from mocap.cs.cmu.edu). She walks onto the grid,
// points out the two rows of cars, raises her arms and drops them for GO!. Once the field has passed
// she walks to her podium, where she waves at everyone who comes by.
const SCALE = 1.735; // 2.95 units tall, to match the slightly oversized cars
const PODIUM_HEIGHT = 0.85;
const RAMP_START = 2.15; // distance from the center of the podium
const RAMP_LENGTH = 2.4;
const MARK = -2.2; // her mark on the grid, just in front of the first row
export const INTRO_TIME = 2.7; // walk to the mark before the countdown starts
const COUNTDOWN_SHOT = 5.9; // countdown time at which the opening shot begins
const ON_MARK = 3.3; // countdown time at which she has to stand there
const WALK_PACE = 0.88;

// Moments in the "go" clip: both arms raised, a short stretch that can be held, and the drop
const ARMS_UP = 0.36;
const ARMS_HELD = 0.06;
const ARMS_DROP = 1.24;

const _v = new THREE.Vector3();
const _x = new THREE.Vector3();

const angleTo = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

function createPodium(accentHex) {
  const podium = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd0d7e2, metalness: 0.9, roughness: 0.22 });
  const standTop = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, PODIUM_HEIGHT, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x1e2433, roughness: 0.55, metalness: 0.45 })
  );
  standTop.position.y = PODIUM_HEIGHT / 2;
  standTop.castShadow = true;
  standTop.receiveShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.14, 3.26), new THREE.MeshBasicMaterial({ color: accentHex }));
  stripe.position.y = 0.77;
  podium.add(standTop, stripe);

  const railPostGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8);
  for (const [px, pz] of [[-1.42, -1.42], [1.42, -1.42], [-1.42, 1.42]]) {
    const p = new THREE.Mesh(railPostGeo, metalMat);
    p.position.set(px, 1.4, pz);
    podium.add(p);
  }
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.065, 0.065), metalMat);
  backRail.position.set(0, 1.92, -1.42);
  const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 2.88), metalMat);
  sideRail.position.set(-1.42, 1.92, 0);
  podium.add(backRail, sideRail);
  return podium;
}

// Ramp from the podium down to the ground: origin at the top edge, leading down along +z
function createRamp() {
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a3142, roughness: 0.6, metalness: 0.4 });
  const ramp = new THREE.Group();
  const landing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.95).translate(0, -0.03, -0.46), mat);
  const slope = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, Math.hypot(PODIUM_HEIGHT, RAMP_LENGTH)), mat);
  slope.rotation.x = Math.atan2(PODIUM_HEIGHT, RAMP_LENGTH);
  slope.position.set(0, -PODIUM_HEIGHT / 2 - 0.03, RAMP_LENGTH / 2);
  landing.receiveShadow = true;
  slope.receiveShadow = true;
  ramp.add(landing, slope);
  return ramp;
}

// Checkered flag on a pole at the corner of the podium
function createFlag() {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.036, 4.1, 8).translate(0, 2.05, 0),
    new THREE.MeshStandardMaterial({ color: 0xd0d7e2, metalness: 0.9, roughness: 0.22 })
  );
  const texture = createCheckerTexture();
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 2);
  const WIDTH = 1.9;
  const geo = new THREE.PlaneGeometry(WIDTH, 1.25, 14, 7).translate(WIDTH / 2, 0, 0);
  const base = geo.attributes.position.clone();
  const cloth = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  cloth.position.y = 3.42;
  cloth.castShadow = true;
  cloth.frustumCulled = false;
  group.add(pole, cloth);

  let phase = 0;
  const update = (dt) => {
    phase += dt * 6.5;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const fx = base.getX(i);
      const fy = base.getY(i);
      const pin = fx / WIDTH;
      const wave = Math.sin(fx * 4.7 - phase + fy * 1.2) + Math.sin(fx * 9.8 - phase * 1.75 - fy * 2) * 0.26;
      pos.setZ(i, wave * 0.13 * pin);
      pos.setY(i, fy - (0.12 + Math.sin(phase * 0.3 + fx * 1.1) * 0.06) * pin * pin);
    }
    pos.needsUpdate = true;
  };
  return { group, update };
}

// `start`: road sample at the start line, `podiumPos`, `podiumYaw`: her place beside the track
export function createRaceMarshal({ accentHex = 0xff3b30, start, podiumPos, podiumYaw, roadHalf }) {
  const root = new THREE.Group();
  const podium = createPodium(accentHex);
  podium.position.copy(podiumPos);
  podium.rotation.y = podiumYaw;
  root.add(podium);

  const actor = new THREE.Group();
  actor.scale.setScalar(SCALE);
  root.add(actor);

  // Soft key light that keeps her clearly visible by day and night
  const keyLight = new THREE.PointLight(0xfff4e6, 16, 20, 1.3);
  root.add(keyLight);

  const flag = createFlag();
  flag.group.position.set(-1.42, PODIUM_HEIGHT, -1.42);
  podium.add(flag.group);

  let rig = null;
  loadMarshal().then((gltf) => {
    if (!gltf) return;
    const model = cloneSkinned(gltf.scene);
    model.traverse((child) => {
      if (!child.isMesh) return;
      child.userData.sharedAsset = true; // geometry and texture are reused by the next track
      child.castShadow = true;
      child.receiveShadow = true;
      child.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6); // room for every pose
    });
    rig = new StarterRig(model, gltf.animations);
    actor.add(model);
  });

  const travel = start.tangent; // direction the cars drive in
  const facingCars = Math.atan2(-travel.x, -travel.z);
  const roadPoint = (along, side, target) =>
    target.copy(start.point).addScaledVector(travel, along).addScaledVector(start.right, side).setY(start.point.y + 0.05);
  const podiumTop = podiumPos.clone().setY(podiumPos.y + PODIUM_HEIGHT);

  // The open corner of the podium points at the approaching cars, and the ramp leads down from there
  const rampTop = podiumTop.clone().addScaledVector(travel, -RAMP_START);
  const rampFoot = podiumTop.clone().addScaledVector(travel, -RAMP_START - RAMP_LENGTH).setY(start.point.y + 0.05);
  const ramp = createRamp();
  ramp.position.copy(rampTop);
  ramp.rotation.y = facingCars;
  root.add(ramp);

  const pos = podiumTop.clone();
  let yaw = podiumYaw;
  let mode = 'podium'; // podium | grid | go | leaving
  let clock = 0;
  let goTime = 0;
  let lateral = 0;
  let sidestep = 0; // -1 | 0 | 1: stepping out of the way of a car
  let pace = 0; // current walking speed
  let waypoint = 0;
  let sinceWave = 0;

  const turnTowards = (target, rate, dt) => {
    const d = angleTo(yaw, target);
    yaw += THREE.MathUtils.clamp(d * (1 - Math.exp(-5 * dt)), -rate * dt, rate * dt);
    return Math.abs(d);
  };

  // Which way to step to let a car through, 0 if none is about to come too close
  const dodgeDirection = (cars) => {
    for (const v of cars) {
      _v.subVectors(v.pos, pos);
      const distance = -_v.dot(travel); // > 0: the car still has to pass her
      if (distance < -2.5 || distance > Math.max(14, (v.forwardSpeed || 0) * 0.9)) continue;
      const gap = _v.dot(start.right);
      const room = sidestep ? 2.8 : 2;
      if (Math.abs(gap) < room) return sidestep || (gap > 0 ? -1 : 1);
    }
    return 0;
  };

  // Walk in the direction she faces, with steps that match the distance covered
  const walk = (speed, clip, dt) => {
    pace += (speed - pace) * (1 - Math.exp(-5 * dt));
    rig?.move(clip, { fade: 0.3, rate: pace / (rig.clips[clip].speed * SCALE) });
    return pace * dt;
  };

  function update(dt, { state = 'menu', countdown = 0, won = false, revving = false, player = null, cars = [] } = {}) {
    dt = Math.min(0.05, Math.max(0.001, dt));
    clock += dt;

    if (state === 'countdown') {
      if (mode !== 'grid') {
        mode = 'grid';
        yaw = facingCars;
        rig?.signal(null, { fade: 0 });
        if (countdown > ON_MARK) rig?.move('enter', { fade: 0, rate: 0, restart: true });
        else rig?.move('stand', { fade: 0 }); // no walk after a restart
      }
    } else if (mode === 'grid') {
      mode = state === 'racing' ? 'go' : 'podium';
      goTime = 0;
      lateral = 0;
      sidestep = 0;
      pace = 0;
      rig?.signal('go', { fade: 0.08, from: ARMS_DROP, rate: 1.15, restart: true });
    }
    if (state === 'menu' && mode !== 'podium') {
      mode = 'podium';
      rig?.signal(null);
    }

    let target = player; // what she looks at
    let attention = 0.8;

    if (mode === 'grid') {
      roadPoint(MARK, 0, pos);
      if (countdown > ON_MARK - 0.05) {
        // The recorded walk ends on the mark exactly when the countdown begins
        const entry = rig?.body[rig.body.length - 1];
        if (entry?.name === 'enter') {
          entry.time = Math.max(0, entry.clip.duration - (countdown - ON_MARK) * WALK_PACE);
          pos.addScaledVector(travel, rig.distanceLeft('enter', entry.time) * SCALE);
        }
        attention = 0.35;
      } else if (rig) {
        rig.move('stand', { fade: 0.45 });
        if (countdown > 2.2) {
          rig.signal('pointRight', { fade: 0.3 });
          attention = 0;
        } else if (countdown > 1.2) {
          // The player waits on her left. Revving gets a "come on, show me!"
          rig.signal(revving ? 'beckon' : 'pointLeft', { fade: 0.3 });
          attention = 0.7;
        } else {
          const ready = rig.signal('go', { fade: 0.3, rate: 0 });
          const t = 1.2 - countdown;
          ready.time = t < ARMS_UP ? t : ARMS_UP + (0.5 - 0.5 * Math.cos((t - ARMS_UP) * 2.4)) * ARMS_HELD;
        }
      }
    } else if (mode === 'go') {
      goTime += dt;
      sidestep = dodgeDirection(cars);
      if (Math.abs(lateral) > roadHalf - 1.5) sidestep = 0;
      if (sidestep) {
        // Jog a few steps to the side
        turnTowards(Math.atan2(start.right.x * sidestep, start.right.z * sidestep), 9, dt);
        lateral += sidestep * walk(5.2, 'jog', dt);
      } else {
        const turning = turnTowards(facingCars, 4, dt) > 0.4;
        if (pace > 0.3) {
          lateral += Math.sign(lateral) * walk(0, 'jog', dt);
        } else {
          pace = 0;
          rig?.move(turning ? 'walk' : 'stand', { fade: 0.3 });
        }
      }
      roadPoint(MARK, lateral, pos);

      let clear = true;
      for (const v of cars) {
        const along = _v.subVectors(v.pos, pos).dot(travel);
        if (along < 3 && along > -45) clear = false;
        // Follow the last car with her eyes
        if (along > -45 && along < 40 && (!target || along < _x.subVectors(target.pos, pos).dot(travel))) target = v;
      }
      if (goTime > 0.55) {
        // Arms down, unless the player is still standing there
        const waiting = goTime > 2 && !sidestep && player && _v.subVectors(player.pos, pos).dot(travel) < -3;
        rig?.signal(waiting ? 'beckon' : null, { fade: 0.4 });
      }
      if (goTime > 1.3 && (clear || goTime > 7)) {
        mode = 'leaving';
        waypoint = 0;
      }
    } else if (mode === 'leaving') {
      rig?.signal(null, { fade: 0.4 });
      attention = 0.4;
      const goal = [rampFoot, rampTop, podiumTop][waypoint];
      _v.subVectors(goal, pos).setY(0);
      const left = _v.length();
      const off = turnTowards(Math.atan2(_v.x, _v.z), 3.2, dt);
      const step = walk(off > 1 ? 1.4 : 3, 'walk', dt);
      if (left < (waypoint === 0 ? 0.7 : 0.25)) {
        waypoint++;
        if (waypoint === 3) {
          mode = 'podium';
          sinceWave = 0;
        }
      } else {
        // Along her nose, bent towards the goal so she can't circle around it
        _x.set(Math.sin(yaw), 0, Math.cos(yaw)).lerp(_v.divideScalar(left), Math.min(1, 1.2 / left)).normalize();
        pos.addScaledVector(_x, step);
        const climb = _x.subVectors(pos, rampFoot).dot(travel) / RAMP_LENGTH;
        pos.y = waypoint === 0 ? rampFoot.y : THREE.MathUtils.lerp(rampFoot.y, rampTop.y, THREE.MathUtils.clamp(climb, 0, 1));
      }
    } else {
      pos.copy(podiumTop);
      pace = 0;
      const turning = turnTowards(podiumYaw, 2.4, dt) > 0.35;
      rig?.move(turning ? 'walk' : 'stand', { fade: 0.35, rate: turning ? 0.8 : 1 });
      const near = player && player.pos.distanceToSquared(pos) < 85 * 85;
      sinceWave = near ? 0 : sinceWave + dt;
      let signal = null;
      if (state === 'finished') signal = won && clock % 7 < 4.5 ? 'cheer' : 'wave';
      else if (near) signal = 'wave';
      else if (sinceWave % 16 > 8) signal = 'hips';
      rig?.signal(signal, { fade: signal === 'hips' ? 0.6 : 0.4, rate: signal === 'wave' ? 0.8 : 1 });
      if (!near && state !== 'finished') attention = 0;
    }

    actor.position.copy(pos);
    actor.rotation.y = yaw;
    keyLight.position.set(pos.x + Math.sin(yaw) * 2.6, pos.y + 4.4, pos.z + Math.cos(yaw) * 2.6);

    if (rig) {
      const look = { yaw: 0, pitch: 0, attention: 0 };
      if (target && attention) {
        _v.subVectors(target.pos, pos);
        const distance = Math.hypot(_v.x, _v.z);
        look.yaw = angleTo(yaw, Math.atan2(_v.x, _v.z));
        look.pitch = Math.atan2(2 - _v.y, Math.max(5, distance)); // down at the car
        if (Math.abs(look.yaw) < 2) look.attention = attention;
      }
      rig.update(dt, look);
    }
    flag.update(dt);
  }

  // Low shot between the front cars that slowly closes in on her. Returns the field of view.
  function frameShot(countdown, eye, look) {
    const p = THREE.MathUtils.smoothstep(COUNTDOWN_SHOT - countdown, 0, COUNTDOWN_SHOT - 0.6);
    roadPoint(THREE.MathUtils.lerp(-16.5, -10.6, p), THREE.MathUtils.lerp(1.5, 0.7, p), eye);
    eye.y += THREE.MathUtils.lerp(0.65, 1.15, p);
    look.copy(actor.position);
    look.y += THREE.MathUtils.lerp(1.8, 2.2, p);
    return THREE.MathUtils.lerp(34, 40, p);
  }

  return { root, position: actor.position, update, frameShot, get mode() { return mode; } };
}
