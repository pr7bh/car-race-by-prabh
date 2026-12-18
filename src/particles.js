import * as THREE from 'three';
import { createSmokeTexture } from './textures.js';

export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.smokeTex = createSmokeTexture();

    // Particle pool (smoke, gravel dust, sparks)
    this.particles = [];
    const MAX_P = 220;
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
        sizeStart: 0.6,
        sizeEnd: 2.2,
        opacity: 0.5,
      });
    }
    this.pCursor = 0;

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

  emit({ x, y, z, vx = 0, vy = 1, vz = 0, color = 0xe8edf2, sizeStart = 0.6, sizeEnd = 2.4, life = 0.55, opacity = 0.45 }) {
    const p = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % this.particles.length;

    p.active = true;
    p.age = 0;
    p.life = life;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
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
      const spd = 4 + Math.random() * 11;
      this.emit({
        x, y: y + 0.5, z,
        vx: Math.cos(ang) * spd,
        vy: 3 + Math.random() * 7,
        vz: Math.sin(ang) * spd,
        color: Math.random() > 0.35 ? 0xffd000 : 0xff6200,
        sizeStart: 0.35,
        sizeEnd: 0.08,
        life: 0.24 + Math.random() * 0.16,
        opacity: 0.95,
      });
    }
  }

  addSkid(x, y, z, yaw) {
    const m = this.skids[this.sCursor];
    this.sCursor = (this.sCursor + 1) % this.skids.length;
    m.position.set(x, y + 0.065, z);
    m.rotation.y = yaw;
    m.visible = true;
  }

  update(dt, camera) {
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
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy *= 0.96;
      const sz = THREE.MathUtils.lerp(p.sizeStart, p.sizeEnd, k);
      p.mesh.scale.setScalar(sz);
      p.mat.opacity = p.opacity * (1 - k);
      p.mesh.quaternion.copy(camera.quaternion);
    }
  }

  clear() {
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const s of this.skids) {
      s.visible = false;
    }
  }

  dispose() {
    this.particles.forEach((p) => {
      this.scene.remove(p.mesh);
      p.mat.dispose();
    });
    if (this.particles[0]) this.particles[0].mesh.geometry.dispose();
    this.skids.forEach((s) => this.scene.remove(s));
    if (this.skids[0]) {
      this.skids[0].geometry.dispose();
      this.skids[0].material.dispose();
    }
    this.smokeTex.dispose();
  }
}
