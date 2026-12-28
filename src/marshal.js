import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadMarshal } from './assets.js';
import { StarterRig } from './starter.js';
import { createCheckerTexture } from './textures.js';

// The race starter ("Blonde Woman In Jeans" by Grauwolf, CC-BY-4.0, simplified, rigged and dressed
// in a racing jacket). She walks onto the grid, points at the cars, drops her arms for GO!, lets the
// field pass on both sides and then runs to her podium, where she waves at everyone who comes by.
const SCALE = 1.735; // 2.95 units tall, to match the slightly oversized cars
const PODIUM_HEIGHT = 0.85;
const WALK_FROM = 3.4; // starting point behind the line, seen from the cars
const MARK = -2.2; // her mark on the grid, just in front of the first row
export const INTRO_TIME = 2.7; // walk to the mark before the countdown starts
const COUNTDOWN_SHOT = 5.9; // countdown time at which the opening shot begins

const _v = new THREE.Vector3();
const _from = new THREE.Vector3();
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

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

// Checkered flag on a pole, in the scale of the character
function createFlag() {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.011, 1.15, 8).translate(0, 0.4, 0),
    new THREE.MeshStandardMaterial({ color: 0xd0d7e2, metalness: 0.9, roughness: 0.22 })
  );
  const texture = createCheckerTexture();
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 2);
  const WIDTH = 0.78;
  const geo = new THREE.PlaneGeometry(WIDTH, 0.52, 14, 7).translate(WIDTH / 2, 0, 0);
  const base = geo.attributes.position.clone();
  const cloth = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  cloth.position.y = 0.7;
  cloth.castShadow = true;
  cloth.frustumCulled = false;
  group.add(pole, cloth);

  let phase = 0;
  let speed = 8;
  let amp = 0.05;
  const update = (dt, energy) => {
    const k = 1 - Math.exp(-8 * dt);
    speed += (6 + energy * 10 - speed) * k;
    amp += (0.035 + energy * 0.075 - amp) * k;
    phase += dt * speed;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const fx = base.getX(i);
      const fy = base.getY(i);
      const pin = fx / WIDTH;
      const wave = Math.sin(fx * 11.5 - phase + fy * 3) + Math.sin(fx * 24 - phase * 1.75 - fy * 5) * 0.26;
      pos.setZ(i, wave * amp * pin);
      pos.setY(i, fy - (0.05 + Math.sin(phase * 0.3 + fx * 2.7) * 0.03) * pin * pin);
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
  flag.group.visible = false;
  actor.add(flag.group);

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
    rig = new StarterRig(model);
    actor.add(model);
    flag.group.visible = true;
  });

  const travel = start.tangent; // direction the cars drive in
  const facingCars = Math.atan2(-travel.x, -travel.z);
  const roadPoint = (along, side, target) =>
    target.copy(start.point).addScaledVector(travel, along).addScaledVector(start.right, side).setY(start.point.y + 0.05);
  const podiumTop = podiumPos.clone().setY(podiumPos.y + PODIUM_HEIGHT);
  const podiumStep = podiumPos.clone().addScaledVector(start.right, -2.1).setY(start.point.y + 0.05);

  const pos = podiumTop.clone();
  const lastPos = pos.clone();
  const goal = new THREE.Vector3();
  let yaw = podiumYaw;
  let mode = 'podium'; // podium | grid | go | leaving
  let clock = 0;
  let goTime = 0;
  let lateral = 0;
  let jump = 0;

  // Walk or run towards `goal`, returns true on arrival
  const moveTo = (speed, dt) => {
    const d = _v.subVectors(goal, pos).length();
    if (d <= speed * dt) {
      pos.copy(goal);
      return true;
    }
    pos.addScaledVector(_v, (speed * dt) / d);
    return false;
  };

  // Step aside for a car that is about to run her over
  const dodge = (cars, dt) => {
    for (const v of cars) {
      const dx = v.pos.x - pos.x;
      const dz = v.pos.z - pos.z;
      const ahead = -(dx * travel.x + dz * travel.z); // > 0: the car still has to pass her
      if (ahead < -2 || ahead > 15) continue;
      const gap = dx * start.right.x + dz * start.right.z;
      if (Math.abs(gap) > 2.5) continue;
      const away = gap > 0 ? -1 : 1;
      lateral = THREE.MathUtils.clamp(lateral + away * 8.5 * dt, -roadHalf + 1.5, roadHalf - 1.5);
    }
  };

  function update(dt, { state = 'menu', countdown = 0, won = false, revving = false, player = null, cars = [] } = {}) {
    dt = Math.min(0.05, Math.max(0.001, dt));
    clock += dt;

    if (state === 'countdown') {
      if (mode !== 'grid') {
        mode = 'grid';
        lateral = 0;
        yaw = facingCars;
        roadPoint(countdown > 3.3 ? WALK_FROM : MARK, 0, pos); // no walk after a restart
        lastPos.copy(pos);
      }
    } else if (mode === 'grid') {
      mode = state === 'racing' ? 'go' : 'podium';
      goTime = 0;
    }
    if (state === 'menu' && mode !== 'podium') mode = 'podium';

    let pose = 'idle';
    let rate = 7;
    let energy = 0.35;
    let turnTo = yaw;
    let lookAtPlayer = 1;
    const extra = { hipX: Math.sin(clock * 1.7) * 0.012, side: Math.sin(clock * 1.7) * 1.5, lean: Math.sin(clock * 2.3) * 0.8 };

    if (mode === 'grid') {
      turnTo = facingCars;
      if (countdown > 3.25) {
        roadPoint(MARK, 0, goal);
        const left = countdown - 3.45;
        const arrived = moveTo(left > 0.05 ? Math.min(4, pos.distanceTo(goal) / left) : 6, dt);
        pose = arrived ? 'idle' : 'walk';
        lookAtPlayer = 0.4;
      } else {
        roadPoint(MARK, 0, pos);
        if (countdown > 2.15) pose = 'pointRight';
        else if (countdown > 1.15) pose = 'pointLeft'; // the player waits on her left
        else pose = 'armsUp';
        lookAtPlayer = pose === 'pointRight' ? 0 : 0.6;
        rate = 11;
        if (pose === 'pointLeft' && revving) {
          // Come on, show me what you've got!
          extra.lEl = 38 + Math.sin(clock * 15) * 34;
          extra.headPitch = Math.sin(clock * 15) * 5;
        } else if (pose === 'armsUp') {
          extra.side = Math.sin(clock * 9) * 3;
          extra.poleAz = Math.sin(clock * 9) * 35;
          energy = 0.8;
        }
      }
    } else if (mode === 'go') {
      goTime += dt;
      dodge(cars, dt);
      _from.copy(pos);
      roadPoint(MARK, lateral, pos);
      pos.lerpVectors(_from, pos, 1 - Math.exp(-14 * dt));
      energy = 1;
      if (goTime < 0.7) {
        pose = 'slash';
        rate = 22;
      } else {
        // Up again, and turn after the cars as they rush by
        pose = 'cheer';
        rate = 9;
        extra.side = Math.sin(clock * 8) * 6;
        extra.poleAz = Math.sin(clock * 8) * 40;
        const passed = player && _v.subVectors(player.pos, pos).dot(travel) > 0;
        if (passed) turnTo = facingCars + Math.PI;
      }
      let clear = true;
      for (const v of cars) {
        const along = _v.subVectors(v.pos, pos).dot(travel);
        if (along < 3 && along > -45) clear = false;
      }
      if (goTime > 1.3 && (clear || goTime > 6)) mode = 'leaving';
    } else if (mode === 'leaving') {
      pose = 'run';
      rate = 10;
      energy = 0.9;
      lookAtPlayer = 0.5;
      const onStep = pos.distanceToSquared(podiumStep) < 0.02 || pos.y > podiumStep.y + 0.02;
      goal.copy(onStep ? podiumTop : podiumStep);
      turnTo = Math.atan2(goal.x - pos.x, goal.z - pos.z);
      if (moveTo(onStep ? 3.6 : 6.4, dt) && onStep) mode = 'podium';
    } else {
      pos.copy(podiumTop);
      turnTo = podiumYaw;
      const near = player && player.pos.distanceToSquared(pos) < 85 * 85;
      if (state === 'finished') {
        pose = won ? 'cheer' : 'wave';
        energy = 1;
      } else if (near) {
        pose = 'wave';
        energy = 0.8;
      }
      if (pose !== 'idle') {
        const beat = Math.sin(clock * (state === 'finished' ? 9 : 6.5));
        extra.rAbd = beat * 16;
        extra.poleAz = beat * 55;
        extra.poleEl = -Math.abs(beat) * 16;
        extra.side = beat * 3;
        if (pose === 'cheer') extra.lEl = beat * 24;
      }
    }

    const hop = state === 'finished' && won && mode === 'podium' ? Math.abs(Math.sin(clock * 5.6)) * 0.3 : 0;
    jump += (hop - jump) * (1 - Math.exp(-18 * dt));

    yaw += angleTo(yaw, turnTo) * (1 - Math.exp(-(mode === 'leaving' ? 12 : 7) * dt));
    actor.position.set(pos.x, pos.y + jump, pos.z);
    actor.rotation.y = yaw;
    keyLight.position.set(pos.x + Math.sin(yaw) * 2.6, pos.y + 4.4, pos.z + Math.cos(yaw) * 2.6);

    if (rig) {
      // Movement and the direction to the player, both seen from her own point of view
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      const vx = (pos.x - lastPos.x) / dt / SCALE;
      const vz = (pos.z - lastPos.z) / dt / SCALE;
      const move = { velX: vx * cos - vz * sin, velZ: vx * sin + vz * cos };
      if (player && lookAtPlayer) {
        const dx = player.pos.x - pos.x;
        const dz = player.pos.z - pos.z;
        const angle = angleTo(yaw, Math.atan2(dx, dz)) / (Math.PI / 180);
        if (Math.abs(angle) < 115) move.lookYaw = THREE.MathUtils.clamp(angle, -60, 60) * lookAtPlayer;
        move.lookPitch = THREE.MathUtils.clamp(60 / Math.max(6, Math.hypot(dx, dz)), 0, 10) * lookAtPlayer;
      }
      rig.aim(pose, extra, rate, dt);
      rig.solve(dt, move);

      // Put the flag into her right hand, with the cloth hanging from a level pole
      actor.updateMatrixWorld(true);
      const hand = rig.bones.handR;
      flag.group.position.set(0.012, -0.085, 0.02).applyMatrix4(hand.matrixWorld);
      actor.worldToLocal(flag.group.position);
      const dir = rig.poleDir;
      _x.set(-1, 0, 0).lerp(_v.set(0, -1, 0), 1 - Math.abs(dir.y));
      _x.addScaledVector(dir, -_x.dot(dir)).normalize();
      _z.crossVectors(_x, dir);
      flag.group.quaternion.setFromRotationMatrix(_m.makeBasis(_x, dir, _z));
      flag.update(dt, energy);
    }
    lastPos.copy(pos);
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
