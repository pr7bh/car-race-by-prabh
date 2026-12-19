import * as THREE from 'three';
import { createSmokeTexture } from './textures.js';

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.smokeTex = createSmokeTexture();

    // Smoke / dust / spark sprite pool
    this.particles = [];
    const MAX_P = 260;
    const pGeo = new THREE.PlaneGeometry(1, 1);

    for (let i = 0; i < MAX_P; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.smokeTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        active: false,
        age: 0,
        life: 0.6,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        sizeStart: 0.6,
        sizeEnd: 2.2,
        opacity: 0.5,
      });
    }
    this.pCursor = 0;

    // 3D tumbling crash debris pool (metallic/painted shards with gravity & bounce!)
    this.debris = [];
    const dGeo = new THREE.BoxGeometry(0.28, 0.08, 0.36);
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xd93025,
        metalness: 0.6,
        roughness: 0.35,
      });
      const m = new THREE.Mesh(dGeo, mat);
      m.visible = false;
      scene.add(m);
      this.debris.push({
        mesh: m,
        mat,
        active: false,
        age: 0,
        life: 1.4,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        groundY: 0,
      });
    }
    this.dCursor = 0;

    // 3D victory confetti pool
    this.confetti = [];
    const cGeo = new THREE.PlaneGeometry(0.32, 0.16);
    const cPalette = [0xffc400, 0xff3b30, 0x00e5ff, 0xffffff, 0x22e66a, 0xff2fa8];
    for (let i = 0; i < 160; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: cPalette[i % cPalette.length],
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(cGeo, mat);
      m.visible = false;
      scene.add(m);
      this.confetti.push({
        mesh: m,
        active: false,
        age: 0,
        life: 4.5,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        sway: Math.random() * Math.PI * 2,
      });
    }
    this.cCursor = 0;

    // Skid mark pool (flat dark quads aligned to asphalt)
    this.skids = [];
    const MAX_SKIDS = 260;
    const sGeo = new THREE.PlaneGeometry(0.46, 1.35);
    sGeo.rotateX(-Math.PI / 2);
    const sMat = new THREE.MeshBasicMaterial({
      color: 0x0b0d12,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    for (let i = 0; i < MAX_SKIDS; i++) {
      const m = new THREE.Mesh(sGeo, sMat);
      m.visible = false;
      scene.add(m);
      this.skids.push(m);
    }
    this.sCursor = 0;
  }

  emit({ x, y, z, vx = 0, vy = 1, vz = 0, gravity = 0, color = 0xe8edf2, sizeStart = 0.6, sizeEnd = 2.4, life = 0.55, opacity = 0.45 }) {
    const p = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % this.particles.length;

    p.active = true;
    p.age = 0;
    p.life = life;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.gravity = gravity;
    p.sizeStart = sizeStart;
    p.sizeEnd = sizeEnd;
    p.opacity = opacity;
    p.mat.color.setHex(color);
    p.mat.opacity = opacity;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(sizeStart);
    p.mesh.visible = true;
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

  emitDebrisBurst(x, y, z, colorA = 0xe62b2b, colorB = 0x22262f, count = 14) {
    for (let i = 0; i < count; i++) {
      const d = this.debris[this.dCursor];
      this.dCursor = (this.dCursor + 1) % this.debris.length;
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 13;
      d.active = true;
      d.age = 0;
      d.life = 1.2 + Math.random() * 0.8;
      d.groundY = y + 0.08;
      d.vx = Math.cos(ang) * spd;
      d.vy = 4.5 + Math.random() * 8.5;
      d.vz = Math.sin(ang) * spd;
      d.rx = (Math.random() - 0.5) * 14;
      d.ry = (Math.random() - 0.5) * 14;
      d.rz = (Math.random() - 0.5) * 14;
      d.mat.color.setHex(i % 3 === 0 ? 0xffc400 : i % 2 === 0 ? colorA : colorB);
      d.mesh.position.set(x + (Math.random() - 0.5) * 0.8, y + 0.65, z + (Math.random() - 0.5) * 0.8);
      const sc = 0.6 + Math.random() * 1.1;
      d.mesh.scale.set(sc, sc, sc * 1.2);
      d.mesh.visible = true;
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
      c.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 3.5,
        origin.y + 1.8 + Math.random() * 1.5,
        origin.z + (Math.random() - 0.5) * 3.5
      );
      c.mesh.visible = true;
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

  addSkid(x, y, z, yaw) {
    const m = this.skids[this.sCursor];
    this.sCursor = (this.sCursor + 1) % this.skids.length;
    m.position.set(x, y + 0.075, z);
    m.rotation.y = yaw;
    m.visible = true;
  }

  update(dt, camera) {
    // Sprites
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const k = p.age / p.life;
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.gravity === 0) p.vy *= 0.96;
      const sz = THREE.MathUtils.lerp(p.sizeStart, p.sizeEnd, k);
      p.mesh.scale.setScalar(sz);
      p.mat.opacity = p.opacity * (1 - k);
      p.mesh.quaternion.copy(camera.quaternion);
    }

    // Tumbling crash debris
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.life) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      d.vy -= 24 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      if (d.mesh.position.y < d.groundY) {
        d.mesh.position.y = d.groundY;
        d.vy *= -0.38;
        d.vx *= 0.65;
        d.vz *= 0.65;
        d.rx *= 0.5;
        d.rz *= 0.5;
      }
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
    }

    // Floating victory confetti
    for (let i = 0; i < this.confetti.length; i++) {
      const c = this.confetti[i];
      if (!c.active) continue;
      c.age += dt;
      if (c.age >= c.life) {
        c.active = false;
        c.mesh.visible = false;
        continue;
      }
      c.vy -= 6.5 * dt;
      c.vx *= 0.985;
      c.vz *= 0.985;
      const sway = Math.sin(c.age * 4 + c.sway) * 2.2;
      c.mesh.position.x += (c.vx + sway) * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.rx * dt;
      c.mesh.rotation.y += c.ry * dt;
      c.mesh.rotation.z += c.rz * dt;
    }
  }

  clear() {
    for (const p of this.particles) { p.active = false; p.mesh.visible = false; }
    for (const d of this.debris) { d.active = false; d.mesh.visible = false; }
    for (const c of this.confetti) { c.active = false; c.mesh.visible = false; }
    for (const s of this.skids) { s.visible = false; }
  }

  dispose() {
    this.particles.forEach((p) => { this.scene.remove(p.mesh); p.mat.dispose(); });
    if (this.particles[0]) this.particles[0].mesh.geometry.dispose();
    this.debris.forEach((d) => { this.scene.remove(d.mesh); d.mat.dispose(); });
    if (this.debris[0]) this.debris[0].mesh.geometry.dispose();
    this.confetti.forEach((c) => { this.scene.remove(c.mesh); c.mesh.material.dispose(); });
    if (this.confetti[0]) this.confetti[0].mesh.geometry.dispose();
    this.skids.forEach((s) => this.scene.remove(s));
    if (this.skids[0]) { this.skids[0].geometry.dispose(); this.skids[0].material.dispose(); }
    this.smokeTex.dispose();
  }
}
