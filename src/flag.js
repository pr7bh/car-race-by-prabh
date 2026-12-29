import * as THREE from 'three';
import { createCheckerTexture } from './textures.js';

// Checkered flag on a hand-held pole. The cloth is simulated: a net of points that hangs from the
// pole, is pulled by gravity and pushed by the wind, and may not stretch. What you see is a smooth
// surface through these points.

const COLUMNS = 11; // points away from the pole
const ROWS = 7; // points along the pole
const FINE = 3; // faces of the surface along one thread of the net
const STEP = 1 / 120;
const GRAVITY = 13;
const AIR_GRIP = 5.5; // how strongly the air takes the cloth along
const MAX_WIND = 24;
const ITERATIONS = 5;

// How each point of the surface follows from four points of the net in a row (Catmull-Rom curve):
// the first of the four, and the weight of each
const curve = (count) => Array.from({ length: (count - 1) * FINE + 1 }, (_, i) => {
  const from = Math.min(count - 2, Math.floor(i / FINE));
  const t = i / FINE - from;
  const [a, b, c, d] = [-t * t * t + 2 * t * t - t, 3 * t * t * t - 5 * t * t + 2, -3 * t * t * t + 4 * t * t + t, t * t * t - t * t].map((w) => w / 2);
  // The cloth goes straight on where it ends
  if (from === 0) return [0, b + 2 * a, c - a, d, 0];
  if (from === count - 2) return [count - 4, 0, a, b - d, c + 2 * d];
  return [from - 1, a, b, c, d];
});
const ACROSS = curve(COLUMNS);
const ALONG = curve(ROWS);

const _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();

// Its own shadow material: with the one all objects share, the shader for the cloth would depend on
// what is drawn right before it, and could still be missing in the middle of a race
const clothShadow = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });

// `length`: pole above the hand, `below`: the part below it, `width`, `height`: size of the cloth
export function createFlag({ length, below, width, height }) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.018, length + below, 8).translate(0, (length - below) / 2, 0),
    new THREE.MeshStandardMaterial({ color: 0xe4e8ee, metalness: 0.35, roughness: 0.35 })
  );
  pole.castShadow = true;

  const texture = createCheckerTexture();
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(0.5, 1.5); // 8 x 6 squares
  const geo = new THREE.PlaneGeometry(width, height, ACROSS.length - 1, ALONG.length - 1);
  const cloth = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.22, side: THREE.DoubleSide })
  );
  cloth.castShadow = true;
  cloth.customDepthMaterial = clothShadow;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(width, height / 2)); // wherever it blows
  group.add(pole, cloth);

  const normals = geo.attributes.normal.array;
  const pos = new Float32Array(COLUMNS * ROWS * 3);
  const last = new Float32Array(pos.length);
  const dx = width / (COLUMNS - 1);
  const dy = height / (ROWS - 1);

  // Threads of the net: [point, point, length, stiffness], and then the same in plain lists of numbers,
  // because the simulation goes through them thousands of times a second
  const threads = [];
  const at = (row, column) => row * COLUMNS + column;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLUMNS; c++) {
      if (c + 1 < COLUMNS) threads.push([at(r, c), at(r, c + 1), dx, 1]);
      if (r + 1 < ROWS) threads.push([at(r, c), at(r + 1, c), dy, 1]);
      if (c + 1 < COLUMNS && r + 1 < ROWS) {
        threads.push([at(r, c), at(r + 1, c + 1), Math.hypot(dx, dy), 0.5]);
        threads.push([at(r + 1, c), at(r, c + 1), Math.hypot(dx, dy), 0.5]);
      }
      if (c + 2 < COLUMNS) threads.push([at(r, c), at(r, c + 2), dx * 2, 0.3]); // resists folding
      if (r + 2 < ROWS) threads.push([at(r, c), at(r + 2, c), dy * 2, 0.3]);
    }
  }
  const loose = threads.filter(([a, b]) => a % COLUMNS || b % COLUMNS); // not along the pole
  const ends = Uint16Array.from(loose.flatMap(([a, b]) => [a * 3, b * 3]));
  const lengths = Float32Array.from(loose.map(([, , length]) => length));
  // How much of a correction each end takes. The pole does not give way.
  const pulls = Float32Array.from(loose.flatMap(([a, b, , stiffness]) => (
    a % COLUMNS === 0 ? [0, stiffness] : b % COLUMNS === 0 ? [stiffness, 0] : [stiffness / 2, stiffness / 2]
  )));

  const grip = new THREE.Vector3();
  const lastGrip = new THREE.Vector3(1e6, 0, 0);
  const dir = new THREE.Vector3(0, 1, 0);
  let clock = 0;
  let rest = 0; // time not simulated yet

  const pinToPole = () => {
    for (let r = 0; r < ROWS; r++) {
      _p.copy(grip).addScaledVector(dir, length - r * dy);
      pos.set([_p.x, _p.y, _p.z], at(r, 0) * 3);
    }
  };

  // Let the cloth hang straight down, for the first frame and after a jump
  const hang = () => {
    pinToPole();
    for (let r = 0; r < ROWS; r++) {
      for (let c = 1; c < COLUMNS; c++) {
        const i = at(r, c) * 3;
        const root = at(r, 0) * 3;
        pos[i] = pos[root] + c * dx * 0.2;
        pos[i + 1] = pos[root + 1] - c * dx * 0.95;
        pos[i + 2] = pos[root + 2] + Math.sin(c + r) * 0.02;
      }
    }
    last.set(pos);
  };

  const step = (wind, floor) => {
    clock += STEP;
    const strength = Math.min(MAX_WIND, wind.length());
    const scale = strength > 0 ? strength / wind.length() : 0;
    const air = AIR_GRIP * STEP;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 1; c < COLUMNS; c++) {
        const i = at(r, c) * 3;
        const n = (r * ACROSS.length + c) * FINE * 3;
        const nx = normals[n];
        const ny = normals[n + 1];
        const nz = normals[n + 2];
        const vx = (pos[i] - last[i]) / STEP;
        const vy = (pos[i + 1] - last[i + 1]) / STEP;
        const vz = (pos[i + 2] - last[i + 2]) / STEP;
        // Eddies travel along the cloth and make it flutter
        const eddy = strength * 0.55 * Math.sin(c * 0.85 - clock * (5 + strength * 0.9) + r * 0.35) + strength * 0.2 * Math.sin(c * 1.9 - clock * 17 - r * 0.8);
        let ax = wind.x * scale + nx * eddy - vx;
        let ay = wind.y * scale + ny * eddy - vy;
        let az = wind.z * scale + nz * eddy - vz;
        // Air slides along the cloth and pushes against it
        const push = ax * nx + ay * ny + az * nz;
        ax = ax * 0.3 + nx * push * 0.7;
        ay = ay * 0.3 + ny * push * 0.7;
        az = az * 0.3 + nz * push * 0.7;
        last[i] = pos[i];
        last[i + 1] = pos[i + 1];
        last[i + 2] = pos[i + 2];
        pos[i] += (vx + ax * air) * STEP;
        pos[i + 1] += (vy + ay * air - GRAVITY * STEP) * STEP;
        pos[i + 2] += (vz + az * air) * STEP;
      }
    }
    for (let k = 0; k < ITERATIONS; k++) {
      for (let t = 0; t < lengths.length; t++) {
        const i = ends[t * 2];
        const j = ends[t * 2 + 1];
        const x = pos[j] - pos[i];
        const y = pos[j + 1] - pos[i + 1];
        const z = pos[j + 2] - pos[i + 2];
        const d = Math.sqrt(x * x + y * y + z * z) || 1e-6;
        const fix = (d - lengths[t]) / d;
        const a = fix * pulls[t * 2];
        const b = fix * pulls[t * 2 + 1];
        pos[i] += x * a;
        pos[i + 1] += y * a;
        pos[i + 2] += z * a;
        pos[j] -= x * b;
        pos[j + 1] -= y * b;
        pos[j + 2] -= z * b;
      }
    }
    for (let i = 1; i < pos.length; i += 3) if (pos[i] < floor) pos[i] = floor;
  };

  // Lay the surface through the net
  const surface = geo.attributes.position.array;
  const line = COLUMNS * 3;
  const fineLine = ACROSS.length * 3;
  const row = new Float32Array(line);
  const drape = () => {
    let out = 0;
    for (let r = 0; r < ALONG.length; r++) {
      const [from, a, b, c, d] = ALONG[r];
      for (let k = 0, i = from * line; k < line; k++, i++) {
        row[k] = pos[i] * a + pos[i + line] * b + pos[i + line * 2] * c + pos[i + line * 3] * d;
      }
      for (let s = 0; s < ACROSS.length; s++) {
        const [first, e, f, g, h] = ACROSS[s];
        for (let i = first * 3; i < first * 3 + 3; i++) {
          surface[out++] = row[i] * e + row[i + 3] * f + row[i + 6] * g + row[i + 9] * h;
        }
      }
    }
    // It faces away from the line to its neighbours along and across the cloth
    for (let r = 0; r < ALONG.length; r++) {
      const above = r > 0 ? -fineLine : 0;
      const below = r < ALONG.length - 1 ? fineLine : 0;
      for (let s = 0; s < ACROSS.length; s++) {
        const i = r * fineLine + s * 3;
        const left = s > 0 ? i - 3 : i;
        const right = s < ACROSS.length - 1 ? i + 3 : i;
        const ux = surface[right] - surface[left];
        const uy = surface[right + 1] - surface[left + 1];
        const uz = surface[right + 2] - surface[left + 2];
        const vx = surface[i + below] - surface[i + above];
        const vy = surface[i + below + 1] - surface[i + above + 1];
        const vz = surface[i + below + 2] - surface[i + above + 2];
        const x = vy * uz - vz * uy;
        const y = vz * ux - vx * uz;
        const z = vx * uy - vy * ux;
        const size = Math.sqrt(x * x + y * y + z * z) || 1;
        normals[i] = x / size;
        normals[i + 1] = y / size;
        normals[i + 2] = z / size;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
  };

  // `hand`: where the pole is held, `direction`: where it points, `floor`: height of the ground
  const update = (dt, hand, direction, wind, floor) => {
    grip.copy(hand);
    dir.copy(direction).normalize();
    pole.position.copy(grip);
    pole.quaternion.copy(_q.setFromUnitVectors(_up, dir));
    if (grip.distanceToSquared(lastGrip) > 4) {
      hang();
      for (let i = 0; i < 60; i++) step(wind, floor); // let the wind fill it before it is seen
      rest = 0;
    }
    lastGrip.copy(grip);
    pinToPole();
    rest = Math.min(rest + dt, STEP * 5);
    while (rest >= STEP) {
      step(wind, floor);
      rest -= STEP;
    }
    drape();
    geo.boundingSphere.center.copy(grip).addScaledVector(dir, length - height / 2);
  };

  return { group, update };
}
