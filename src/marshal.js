import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadMarshal } from './assets.js';
import { createFlag } from './flag.js';
import { StarterRig } from './starter.js';

// The race starter ("Azure Horizon Bikini Portrait" by markrobust10, rebuilt with a skeleton and moved
// by motion capture, see the credits in README.md). She walks onto the grid with a checkered flag,
// points out the two rows of cars, throws both arms up and drops the flag for GO!. The cars rush past,
// she turns and waves the flag after them, then walks to her podium, where she waves at everyone who
// comes by.
const SCALE = 1.735; // 3.1 units tall in her heels, to match the slightly oversized cars
const PODIUM_HEIGHT = 0.85;
const RAMP_START = 2.15; // distance from the center of the podium
const RAMP_LENGTH = 2.4;
const MARK = -2.2; // her mark on the grid, just in front of the first row
export const INTRO_TIME = 3.2; // walk to the mark before the countdown starts
const COUNTDOWN_SHOT = 6.4; // countdown time at which the opening shot begins
const ON_MARK = 3.3; // countdown time at which she has to stand there
const WALK_PACE = 1.04;
const WALK_SPEED = 2.3; // units per second on the way to her podium
const RUN_SPEED = 6;
const SEEN_FROM = 110; // further away she is too small to see, and keeps still

// The "drop" clip: both arms come down, she bows after them and stands up again
const DROP_START = 0.36;
const DROP_LOWEST = 0.97;
const DROP_END = 1.75;

// Where the flag pole points, as seen by her (x: her left, y: up, z: ahead)
export const POLE = {
  carried: new THREE.Vector3(-0.26, 0.95, 0.16).normalize(),
  pointing: new THREE.Vector3(-0.72, 0.62, 0.3).normalize(),
  raised: new THREE.Vector3(-0.22, 0.97, 0.05).normalize(),
  forward: new THREE.Vector3(-0.72, 0.28, 0.63).normalize(),
  dropped: new THREE.Vector3(-0.9, -0.22, 0.36).normalize(),
};

const _v = new THREE.Vector3();
const _x = new THREE.Vector3();
const _wind = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const smooth = THREE.MathUtils.smoothstep;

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

// Puts the starter into `actor` as soon as her model has arrived. Resolves with the rig that moves her.
export async function spawnStarter(actor) {
  const gltf = await loadMarshal();
  if (!gltf) return null;
  const model = cloneSkinned(gltf.scene);
  model.traverse((child) => {
    if (!child.isMesh) return;
    child.userData.sharedAsset = true; // geometry and texture are reused by the next track
    child.castShadow = true;
    child.receiveShadow = true;
    child.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6); // room for every pose
  });
  const rig = new StarterRig(model, gltf.animations);
  actor.add(model);
  return rig;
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

  const flag = createFlag({ length: 1.62, below: 0.2, width: 1.25, height: 0.94 });
  flag.group.visible = false;
  root.add(flag.group);

  let rig = null;
  spawnStarter(actor).then((spawned) => {
    rig = spawned;
    flag.group.visible = !!rig;
  });

  const travel = start.tangent; // direction the cars drive in
  const facingCars = Math.atan2(-travel.x, -travel.z);
  const roadPoint = (along, side, target) =>
    target.copy(start.point).addScaledVector(travel, along).addScaledVector(start.right, side).setY(start.point.y + 0.05);
  const podiumTop = podiumPos.clone().setY(podiumPos.y + PODIUM_HEIGHT);

  // The open corner of the podium points at the approaching cars, and the ramp leads down from there
  const rampTop = podiumTop.clone().addScaledVector(travel, -RAMP_START);
  const rampFoot = podiumTop.clone().addScaledVector(travel, -RAMP_START - RAMP_LENGTH).setY(start.point.y + 0.012);
  const ramp = createRamp();
  ramp.position.copy(rampTop);
  ramp.rotation.y = facingCars;
  root.add(ramp);

  // The ground beside the start line: asphalt, curb, gravel. `side`: distance from the middle of the road
  const groundAt = (side) => start.point.y + (side < roadHalf - 0.1 ? 0.05 : side < roadHalf + 1.4 ? 0.13 : -0.04);

  const pos = podiumTop.clone();
  let yaw = podiumYaw;
  let mode = 'podium'; // podium | grid | go | watching | leaving
  let clock = 0;
  let goTime = 0;
  let lateral = 0;
  let sidestep = 0; // -1 | 0 | 1: stepping out of the way of a car
  let pace = 0; // current walking speed
  let waypoint = 0;
  let turnFrom = 0; // heading before she turns around
  let lastYaw = podiumYaw;
  const lastPos = podiumTop.clone();
  const wind = new THREE.Vector3();
  const pole = POLE.carried.clone();
  const hand = new THREE.Vector3();
  const poleDir = new THREE.Vector3();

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

  // A light breeze, and the rush of air behind every car that passes
  const updateWind = (cars, dt) => {
    // (from the podium side, so the flag in her right hand streams away from her on the grid)
    const gust = 1 + 0.25 * Math.sin(clock * 0.9) + 0.15 * Math.sin(clock * 2.3);
    _x.copy(start.right).multiplyScalar(-4.6 * gust).addScaledVector(travel, 1.2 * gust);
    for (const v of cars) {
      _v.subVectors(v.pos, pos);
      const beside = _v.dot(start.right);
      const behind = _v.dot(travel) - 2.5; // the strongest pull is just behind the car
      const near = Math.exp(-(beside * beside) / 22 - (behind * behind) / 45);
      _x.addScaledVector(travel, (v.forwardSpeed || 0) * 0.6 * near);
    }
    wind.lerp(_x, 1 - Math.exp(-9 * dt));
  };

  // The pole swings from side to side overhead
  const waveFlag = () => pole.set(-0.12 + 0.62 * Math.sin(clock * 4.6), 0.9, 0.15).normalize();

  // Walk in the direction she faces, with steps that match the distance covered
  const walk = (speed, clip, dt) => {
    pace += (speed - pace) * (1 - Math.exp(-5 * dt));
    rig?.move(clip, { fade: 0.3, rate: pace / (rig.clips[clip].speed * SCALE) });
    return pace * dt;
  };

  function update(dt, { state = 'menu', countdown = 0, won = false, revving = false, player = null, cars = [], eye = null } = {}) {
    dt = Math.min(0.05, Math.max(0.001, dt));
    clock += dt;

    if (state === 'countdown') {
      if (mode !== 'grid') {
        mode = 'grid';
        yaw = facingCars;
        rig?.signal(null, { fade: 0 });
        rig?.move('enter', { fade: 0, rate: 0, restart: true });
        rig?.cut();
      }
    } else if (mode === 'grid') {
      mode = state === 'racing' ? 'go' : 'podium';
      goTime = 0;
      lateral = 0;
      sidestep = 0;
      pace = 0;
      if (mode === 'go') rig?.move('drop', { fade: 0.12, from: DROP_START, rate: 1.7 });
      rig?.signal(null, { fade: 0.12 });
    }
    if (state === 'menu' && mode !== 'podium') {
      mode = 'podium';
      rig?.signal(null);
    }

    let target = player; // what she looks at
    let attention = 0.8;
    let carry = 1; // the right arm just carries the flag
    let fingers = 'rest';
    pole.copy(POLE.carried);

    if (mode === 'grid') {
      roadPoint(MARK, 0, pos);
      const entry = rig?.body[rig.body.length - 1];
      if (entry) {
        const { settle } = entry.clip.info;
        if (countdown > ON_MARK) {
          // The recorded walk ends on the mark exactly when the countdown begins
          entry.time = Math.max(0, settle - (countdown - ON_MARK) * WALK_PACE);
          attention = 0.35;
        } else {
          // She stays the way she stopped, shifting her weight a little
          entry.time = settle + (entry.clip.duration - settle) * (0.5 - 0.5 * Math.cos((ON_MARK - countdown) * 1.5));
          if (countdown > 2.2) {
            rig.signal('pointRight', { fade: 0.3 });
            fingers = 'hip';
            carry = 0;
            pole.copy(POLE.pointing);
            attention = 0;
          } else if (countdown > 1.2) {
            // The player waits on her left. Revving gets a "come on, show me!"
            rig.signal(revving ? 'beckon' : 'pointLeft', { fade: 0.3 });
            fingers = revving ? 'open' : 'point';
            attention = 0.7;
          } else {
            // Both arms up, and the flag sways overhead until it drops
            rig.signal('go', { fade: 0.18 });
            fingers = 'open';
            carry = 0;
            pole.copy(POLE.raised);
            pole.x += 0.3 * Math.sin((1.2 - countdown) * 5) * smooth(1.2 - countdown, 0.3, 0.7);
            pole.normalize();
          }
        }
        pos.addScaledVector(travel, rig.distanceLeft('enter', entry.time) * SCALE);
      }
    } else if (mode === 'go') {
      goTime += dt;
      sidestep = dodgeDirection(cars);
      if (Math.abs(lateral) > roadHalf - 1.5) sidestep = 0;
      const swing = rig?.body[rig.body.length - 1];
      const swinging = swing?.name === 'drop' && swing.time < DROP_END;
      if (sidestep) {
        // Jog a few steps to the side
        turnTowards(Math.atan2(start.right.x * sidestep, start.right.z * sidestep), 9, dt);
        lateral += sidestep * walk(RUN_SPEED, 'jog', dt);
      } else if (swinging) {
        // Down with full force, stay low while the first cars rush by, then up again
        const target = swing.time < DROP_LOWEST ? 1.7 : goTime < 0.95 ? 0.1 : 1.1;
        swing.rate += (target - swing.rate) * (1 - Math.exp(-16 * dt));
        const down = smooth(swing.time, DROP_START, DROP_LOWEST - 0.12);
        const up = smooth(swing.time, DROP_LOWEST + 0.12, DROP_END);
        if (down < 0.5) pole.lerpVectors(POLE.raised, POLE.forward, down * 2);
        else pole.lerpVectors(POLE.forward, POLE.dropped, down * 2 - 1);
        pole.lerp(POLE.carried, up).normalize();
        carry = up;
        fingers = up > 0.5 ? 'rest' : 'open';
        attention = goTime < 0.95 ? 0.25 : 0.8;
      } else {
        const turning = turnTowards(facingCars, 4, dt) > 0.4;
        if (pace > 0.3) {
          lateral += Math.sign(lateral) * walk(0, 'jog', dt);
        } else {
          pace = 0;
          rig?.move(turning ? 'walk' : 'stand', { fade: 0.35 });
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
      if (goTime > 2 && rig) {
        // Come on, what are you waiting for?
        const waiting = !sidestep && player && _v.subVectors(player.pos, pos).dot(travel) < -3;
        rig.signal(waiting ? 'beckon' : null, { fade: 0.4 });
        if (waiting) fingers = 'open';
      }
      if (!swinging && pace < 0.3 && (clear || goTime > 7)) {
        mode = clear && rig ? 'watching' : 'leaving';
        goTime = 0;
        turnFrom = yaw;
        waypoint = 0;
        rig?.signal(null, { fade: 0.4 });
        if (mode === 'watching') rig.move('turn', { fade: 0.25, rate: 1.6 });
      }
    } else if (mode === 'watching') {
      // Turn around to watch the cars disappear, and wave the flag after them
      goTime += dt;
      const turn = rig.body[rig.body.length - 1];
      if (turn.name === 'turn') yaw = turnFrom + turn.clip.yawAt(turn.time) * smooth(goTime, 0, 0.25);
      if (turn.name === 'turn' && turn.time >= turn.clip.duration) rig.move('stand', { fade: 0.5 });
      if (goTime > 1.1) {
        rig.signal('cheer', { fade: 0.45, rate: 0.7 });
        waveFlag();
        carry = 0;
        fingers = 'open';
      }
      attention = goTime > 0.8 ? 0.6 : 0;
      if (goTime > 4.6) mode = 'leaving';
    } else if (mode === 'leaving') {
      rig?.signal(null, { fade: 0.4 });
      attention = 0.4;
      const goal = [rampFoot, rampTop, podiumTop][waypoint];
      _v.subVectors(goal, pos).setY(0);
      const left = _v.length();
      const off = turnTowards(Math.atan2(_v.x, _v.z), 3.2, dt);
      const step = walk(off > 1 ? 1.4 : WALK_SPEED, 'walk', dt);
      if (left < (waypoint === 0 ? 0.7 : 0.25)) {
        waypoint++;
        if (waypoint === 3) mode = 'podium';
      } else {
        // Along her nose, bent towards the goal so she can't circle around it
        _x.set(Math.sin(yaw), 0, Math.cos(yaw)).lerp(_v.divideScalar(left), Math.min(1, 1.2 / left)).normalize();
        pos.addScaledVector(_x, step);
        const climb = _x.subVectors(pos, rampFoot).dot(travel) / RAMP_LENGTH;
        const floor = waypoint === 0
          ? groundAt(_x.subVectors(pos, start.point).dot(start.right))
          : THREE.MathUtils.lerp(rampFoot.y, rampTop.y, THREE.MathUtils.clamp(climb, 0, 1));
        pos.y += THREE.MathUtils.clamp(floor - pos.y, -1.3 * dt, 1.3 * dt);
      }
    } else {
      pos.copy(podiumTop);
      pace = 0;
      const turning = turnTowards(podiumYaw, 2.4, dt) > 0.35;
      rig?.move(turning ? 'walk' : 'stand', { fade: 0.35, rate: turning ? 0.8 : 1 });
      const near = player && player.pos.distanceToSquared(pos) < 85 * 85;
      let signal = null;
      if (near) signal = 'cheer';
      if (state === 'finished') signal = won && clock % 7 < 4.5 ? 'cheer' : 'wave';
      rig?.signal(signal, { fade: 0.4, rate: 0.7 });
      if (signal) fingers = 'open';
      if (signal === 'cheer') {
        waveFlag();
        carry = 0;
      }
      if (!near && state !== 'finished') attention = 0;
    }

    actor.position.copy(pos);
    actor.rotation.y = yaw;
    keyLight.position.set(pos.x + Math.sin(yaw) * 2.6, pos.y + 4.4, pos.z + Math.cos(yaw) * 2.6);

    updateWind(cars, dt);
    const offDuty = mode === 'leaving' || mode === 'podium';
    if (rig && !(offDuty && eye && eye.distanceToSquared(pos) > SEEN_FROM ** 2)) {
      // The air she feels includes her own movement
      _v.subVectors(pos, lastPos);
      const moved = _v.length() < 1 ? 1 / dt : 0;
      const look = {
        yaw: 0, pitch: 0, attention: 0, carry, pole,
        wind: _wind.copy(wind).addScaledVector(_v, -moved).applyAxisAngle(UP, -yaw),
        spin: moved ? angleTo(lastYaw, yaw) : 0,
      };
      lastPos.copy(pos);
      lastYaw = yaw;
      if (target && attention) {
        _v.subVectors(target.pos, pos);
        const distance = Math.hypot(_v.x, _v.z);
        look.yaw = angleTo(yaw, Math.atan2(_v.x, _v.z));
        look.pitch = Math.atan2(2 - _v.y, Math.max(5, distance)); // down at the car
        if (Math.abs(look.yaw) < 2) look.attention = attention;
      }
      rig.fingers(fingers === 'rest' && rig.handsOnHips ? 'hip' : fingers);
      rig.update(dt, look);
      actor.updateWorldMatrix(true, false);
      rig.gripPole(hand, poleDir);
      flag.update(dt, hand, poleDir, wind, pos.y);
    }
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
