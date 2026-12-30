import * as THREE from 'three';
import { createSmokeTexture } from './textures.js';

const _obj = new THREE.Object3D();
const _color = new THREE.Color();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _fwd = new THREE.Vector3();

// One InstancedMesh per effect type: a whole pool is a single draw call however many are alive
function makePool(scene, geometry, material, capacity, { colored = false, renderOrder = 0 } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (colored) {
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false; // instances are spread over the world
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = renderOrder;
  scene.add(mesh);
  return mesh;
}

// Upload only the instances in use
function commit(attribute, count) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

// A torn piece of sheet metal: a crooked, bent plate
function createShardGeometry() {
  const at = [[-0.16, 0, -0.17], [0.12, 0.02, -0.19], [0.17, 0.05, 0.04], [0.05, -0.02, 0.2], [-0.13, 0.04, 0.13]];
  const flat = [];
  const thick = 0.022;
  const push = (...corners) => corners.forEach((p) => flat.push(...p));
  const top = at.map(([x, y, z]) => [x, y + thick, z]);
  const bottom = at.map(([x, y, z]) => [x, y - thick, z]);
  for (let i = 1; i < at.length - 1; i++) {
    push(top[0], top[i + 1], top[i]);
    push(bottom[0], bottom[i], bottom[i + 1]);
  }
  at.forEach((_, i) => {
    const n = (i + 1) % at.length;
    push(top[i], top[n], bottom[n], top[i], bottom[n], bottom[i]);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(flat), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.smokeTex = createSmokeTexture();

    // Smoke / dust / spark sprite pool
    const MAX_P = 260;
    this.particles = [];
    for (let i = 0; i < MAX_P; i++) {
      this.particles.push({
        active: false,
        age: 0,
        life: 0.6,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        r: 1, g: 1, b: 1,
        gravity: 0,
        sizeStart: 0.6,
        sizeEnd: 2.2,
        opacity: 0.5,
      });
    }
    this.pCursor = 0;

    const pGeo = new THREE.PlaneGeometry(1, 1);
    this.pAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX_P), 1);
    this.pAlpha.setUsage(THREE.DynamicDrawUsage);
    pGeo.setAttribute('instanceAlpha', this.pAlpha);
    const pMat = new THREE.MeshBasicMaterial({ map: this.smokeTex, transparent: true, depthWrite: false });
    // Per-instance opacity so every puff can fade on its own
    pMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float instanceAlpha;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.a *= instanceAlpha;');
    };
    this.pMesh = makePool(scene, pGeo, pMat, MAX_P, { colored: true, renderOrder: 4 });

    // 3D tumbling crash debris pool (metallic/painted shards with gravity & bounce!)
    const MAX_D = 200;
    this.debris = [];
    for (let i = 0; i < MAX_D; i++) {
      this.debris.push({
        active: false,
        age: 0,
        life: 1.4,
        x: 0, y: 0, z: 0,
        ax: 0, ay: 0, az: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        scale: 1,
        long: 1,
        thick: 1,
        color: 0xd93025,
        ground: null,
      });
    }
    this.dCursor = 0;
    this.dMesh = makePool(
      scene,
      createShardGeometry(),
      new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.35 }),
      MAX_D,
      { colored: true }
    );

    // 3D victory confetti pool
    const MAX_C = 160;
    const cPalette = [0xffc400, 0xff3b30, 0x00e5ff, 0xffffff, 0x22e66a, 0xff2fa8];
    this.confetti = [];
    for (let i = 0; i < MAX_C; i++) {
      this.confetti.push({
        active: false,
        age: 0,
        life: 4.5,
        x: 0, y: 0, z: 0,
        ax: 0, ay: 0, az: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        color: cPalette[i % cPalette.length],
        sway: Math.random() * Math.PI * 2,
      });
    }
    this.cCursor = 0;
    this.cMesh = makePool(
      scene,
      new THREE.PlaneGeometry(0.32, 0.16),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      MAX_C,
      { colored: true }
    );

    // Skid mark pool (flat dark quads aligned to asphalt)
    this.maxSkids = 260;
    const sGeo = new THREE.PlaneGeometry(0.34, 1);
    sGeo.rotateX(-Math.PI / 2);
    this.sMesh = makePool(
      scene,
      sGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0b0d12,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      }),
      this.maxSkids,
      { renderOrder: 0.5 }
    );
    this.sCursor = 0;
    this.skidsDirty = false;
  }

  emit({ x, y, z, vx = 0, vy = 1, vz = 0, gravity = 0, color = 0xe8edf2, sizeStart = 0.6, sizeEnd = 2.4, life = 0.55, opacity = 0.45 }) {
    const p = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % this.particles.length;

    p.active = true;
    p.age = 0;
    p.life = life;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.gravity = gravity;
    p.sizeStart = sizeStart;
    p.sizeEnd = sizeEnd;
    p.opacity = opacity;
    _color.setHex(color);
    p.r = _color.r;
    p.g = _color.g;
    p.b = _color.b;
  }

  emitSparkBurst(x, y, z, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 14;
      this.emit({
        x, y: y + 0.5, z,
        vx: Math.cos(ang) * spd,
        vy: 3.5 + Math.random() * 8,
        vz: Math.sin(ang) * spd,
        gravity: 16,
        color: Math.random() > 0.35 ? 0xffd000 : 0xff6200,
        sizeStart: 0.38,
        sizeEnd: 0.08,
        life: 0.28 + Math.random() * 0.2,
        opacity: 0.98,
      });
    }
  }

  // `car`: the pieces fly on in the direction it had, over a road as steep as it is there
  emitDebrisBurst(x, y, z, colorA, colorB, count, car) {
    const ground = { x, y: y + 0.045, z, slopeX: Math.sin(car.yaw) * (car.slope || 0), slopeZ: Math.cos(car.yaw) * (car.slope || 0) };
    for (let i = 0; i < count; i++) {
      const d = this.debris[this.dCursor];
      this.dCursor = (this.dCursor + 1) % this.debris.length;
      const ang = Math.random() * Math.PI * 2;
      const spd = 1 + Math.random() ** 2 * 9;
      const along = 0.25 + Math.random() * 0.6;
      d.active = true;
      d.age = 0;
      d.life = 4 + Math.random() * 4;
      d.ground = ground;
      d.vx = car.vx * along + Math.cos(ang) * spd;
      d.vy = 1 + Math.random() ** 1.6 * 8;
      d.vz = car.vz * along + Math.sin(ang) * spd;
      d.rx = (Math.random() - 0.5) * 26;
      d.ry = (Math.random() - 0.5) * 20;
      d.rz = (Math.random() - 0.5) * 26;
      // Paint of both cars, dark plastic, many splinters of glass, and a few of the lamps
      const kind = Math.random();
      d.color = kind < 0.16 ? colorA : kind < 0.3 ? colorB : kind < 0.55 ? 0x14171d : kind < 0.88 ? 0xc3d3da : kind < 0.95 ? 0xa80f14 : 0xe08a1a;
      d.x = x + (Math.random() - 0.5) * 0.8;
      d.y = y + 0.65;
      d.z = z + (Math.random() - 0.5) * 0.8;
      d.scale = kind < 0.55 ? 0.14 + Math.random() ** 4 * 0.8 : 0.07 + Math.random() ** 2 * 0.18; // many small pieces, few large ones
      d.long = 0.7 + Math.random() * 1.6;
      d.thick = 0.5 + Math.random();
    }
    this.emitSparkBurst(x, y, z, 16);
    // Dark impact smoke puff
    for (let i = 0; i < 6; i++) {
      this.emit({
        x: x + (Math.random() - 0.5) * 1.4,
        y: y + 0.7,
        z: z + (Math.random() - 0.5) * 1.4,
        vx: (Math.random() - 0.5) * 3,
        vy: 2.2 + Math.random() * 2.5,
        vz: (Math.random() - 0.5) * 3,
        color: i % 2 === 0 ? 0x3b4048 : 0xdde3ea,
        sizeStart: 0.9,
        sizeEnd: 3.4,
        life: 0.85,
        opacity: 0.52,
      });
    }
  }

  launchConfettiBurst(origin, count = 80) {
    for (let i = 0; i < count; i++) {
      const c = this.confetti[this.cCursor];
      this.cCursor = (this.cCursor + 1) % this.confetti.length;
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 9.5;
      c.active = true;
      c.age = 0;
      c.life = 3.8 + Math.random() * 2.2;
      c.vx = Math.cos(ang) * spd;
      c.vy = 8.5 + Math.random() * 10.5;
      c.vz = Math.sin(ang) * spd;
      c.rx = (Math.random() - 0.5) * 10;
      c.ry = (Math.random() - 0.5) * 10;
      c.rz = (Math.random() - 0.5) * 10;
      c.x = origin.x + (Math.random() - 0.5) * 3.5;
      c.y = origin.y + 1.8 + Math.random() * 1.5;
      c.z = origin.z + (Math.random() - 0.5) * 3.5;
    }
  }

  launchFirework(origin, colorHex = 0xffc400) {
    for (let i = 0; i < 28; i++) {
      const phi = Math.acos(2 * Math.random() - 1);
      const theta = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 12;
      this.emit({
        x: origin.x,
        y: origin.y + 14 + Math.random() * 6,
        z: origin.z,
        vx: Math.sin(phi) * Math.cos(theta) * spd,
        vy: Math.cos(phi) * spd + 3,
        vz: Math.sin(phi) * Math.sin(theta) * spd,
        gravity: 9.5,
        color: i % 3 === 0 ? 0xffffff : colorHex,
        sizeStart: 0.9,
        sizeEnd: 0.15,
        life: 0.9 + Math.random() * 0.6,
        opacity: 0.98,
      });
    }
  }

  // A mark of this length that ends here. `yaw`: the way the tire has come.
  addSkid(x, y, z, yaw, length) {
    _obj.position.set(x - Math.sin(yaw) * length * 0.5, y + 0.06, z - Math.cos(yaw) * length * 0.5);
    _obj.rotation.set(0, yaw, 0);
    _obj.scale.set(1, 1, length);
    _obj.updateMatrix();
    this.sMesh.setMatrixAt(this.sCursor, _obj.matrix);
    this.sCursor = (this.sCursor + 1) % this.maxSkids;
    this.sMesh.count = Math.min(this.maxSkids, Math.max(this.sMesh.count, this.sCursor || this.maxSkids));
    this.sMesh.visible = true;
    this.skidsDirty = true;
  }

  update(dt, camera) {
    this.updateParticles(dt, camera);
    this.updateDebris(dt);
    this.updateConfetti(dt);
    if (this.skidsDirty) {
      this.skidsDirty = false;
      commit(this.sMesh.instanceMatrix, this.sMesh.count);
    }
  }

  updateParticles(dt, camera) {
    // Camera axes, shared by every camera-facing sprite
    _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _fwd.set(0, 0, 1).applyQuaternion(camera.quaternion);
    const mat = this.pMesh.instanceMatrix.array;
    const col = this.pMesh.instanceColor.array;
    const alpha = this.pAlpha.array;

    let n = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      const k = p.age / p.life;
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.gravity === 0) p.vy *= 0.96;

      const sz = p.sizeStart + (p.sizeEnd - p.sizeStart) * k;
      const o = n * 16;
      mat[o] = _right.x * sz; mat[o + 1] = _right.y * sz; mat[o + 2] = _right.z * sz; mat[o + 3] = 0;
      mat[o + 4] = _up.x * sz; mat[o + 5] = _up.y * sz; mat[o + 6] = _up.z * sz; mat[o + 7] = 0;
      mat[o + 8] = _fwd.x * sz; mat[o + 9] = _fwd.y * sz; mat[o + 10] = _fwd.z * sz; mat[o + 11] = 0;
      mat[o + 12] = p.x; mat[o + 13] = p.y; mat[o + 14] = p.z; mat[o + 15] = 1;
      col[n * 3] = p.r;
      col[n * 3 + 1] = p.g;
      col[n * 3 + 2] = p.b;
      alpha[n] = p.opacity * (1 - k);
      n++;
    }
    this.pMesh.count = n;
    this.pMesh.visible = n > 0;
    if (n > 0) {
      commit(this.pMesh.instanceMatrix, n);
      commit(this.pMesh.instanceColor, n);
      commit(this.pAlpha, n);
    }
  }

  updateDebris(dt) {
    let n = 0;
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.life) {
        d.active = false;
        continue;
      }
      d.vy -= 24 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      const { ground } = d;
      const floor = ground.y + (d.x - ground.x) * ground.slopeX + (d.z - ground.z) * ground.slopeZ;
      if (d.y <= floor) {
        // Bounces a little, then slides to a stop and lies flat
        d.y = floor;
        d.vy = d.vy < -2.5 ? d.vy * -0.36 : 0;
        const grip = Math.exp(-dt * 3.2);
        d.vx *= grip;
        d.vz *= grip;
        d.ry *= grip;
        if (d.vy === 0) {
          d.rx = 0;
          d.rz = 0;
          const settle = Math.min(1, dt * 14);
          d.ax += (Math.round(d.ax / Math.PI) * Math.PI - d.ax) * settle;
          d.az += (Math.round(d.az / Math.PI) * Math.PI - d.az) * settle;
        }
      }
      d.ax += d.rx * dt;
      d.ay += d.ry * dt;
      d.az += d.rz * dt;
      _obj.position.set(d.x, d.y, d.z);
      _obj.rotation.set(d.ax, d.ay, d.az);
      const size = d.scale * Math.min(1, (d.life - d.age) * 3);
      _obj.scale.set(size, size * d.thick, size * d.long);
      _obj.updateMatrix();
      this.dMesh.setMatrixAt(n, _obj.matrix);
      this.dMesh.setColorAt(n, _color.setHex(d.color));
      n++;
    }
    this.commitPool(this.dMesh, n);
  }

  updateConfetti(dt) {
    let n = 0;
    for (let i = 0; i < this.confetti.length; i++) {
      const c = this.confetti[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        continue;
      }
      c.vy -= 6.5 * dt;
      c.vx *= 0.985;
      c.vz *= 0.985;
      const sway = Math.sin(c.age * 4 + c.sway) * 2.2;
      c.x += (c.vx + sway) * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      c.ax += c.rx * dt;
      c.ay += c.ry * dt;
      c.az += c.rz * dt;
      _obj.position.set(c.x, c.y, c.z);
      _obj.rotation.set(c.ax, c.ay, c.az);
      _obj.scale.setScalar(1);
      _obj.updateMatrix();
      this.cMesh.setMatrixAt(n, _obj.matrix);
      this.cMesh.setColorAt(n, _color.setHex(c.color));
      n++;
    }
    this.commitPool(this.cMesh, n);
  }

  commitPool(mesh, n) {
    mesh.count = n;
    mesh.visible = n > 0;
    if (n > 0) {
      commit(mesh.instanceMatrix, n);
      commit(mesh.instanceColor, n);
    }
  }

  clear() {
    for (const p of this.particles) p.active = false;
    for (const d of this.debris) d.active = false;
    for (const c of this.confetti) c.active = false;
    for (const mesh of [this.pMesh, this.dMesh, this.cMesh, this.sMesh]) {
      mesh.count = 0;
      mesh.visible = false;
    }
    this.sCursor = 0;
    this.skidsDirty = false;
  }

  dispose() {
    for (const mesh of [this.pMesh, this.dMesh, this.cMesh, this.sMesh]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    this.smokeTex.dispose();
  }
}
