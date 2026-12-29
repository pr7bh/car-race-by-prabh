import * as THREE from 'three';
import { fbm, getNoiseTexture, noise2, sceneTime } from './sky.js';

// Phones and tablets get lighter versions of the most detailed scenery
export const LITE = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

const smooth = THREE.MathUtils.smoothstep;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function colorTexture(canvas, repeat = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Make a foliage material sway in the wind. With `flatLit`, both sides of a leaf card are lit by
// the normal stored in the geometry, which gives tree crowns soft, rounded shading.
export function addWind(material, amount, { tipOnly = false, flatLit = true } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sceneTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 windAt = instanceMatrix[3].xyz;
        #else
          vec3 windAt = position;
        #endif
        float gust = sin(uTime * 1.7 + windAt.x * 0.21 + windAt.z * 0.17) + 0.5 * sin(uTime * 3.9 + windAt.x * 0.7);
        transformed.xz += vec2(0.8, 0.45) * gust * ${amount.toFixed(3)}${tipOnly ? ' * uv.y' : ''};`);
    if (flatLit) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')
      );
    }
  };
  material.customProgramCacheKey = () => `wind-${amount}-${tipOnly}-${flatLit}`;
  return material;
}

// Ring of distant peaks or hills around the circuit, displaced by ridged noise
export function createMountainRing({ center, inner, outer, base, height, scale, seed, sharpness = 2, material, colorAt, mask = null }) {
  const SEG = LITE ? 160 : 260;
  const ROWS = LITE ? 14 : 26;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let j = 0; j <= ROWS; j++) {
    const t = j / ROWS;
    const r = inner + (outer - inner) * t;
    for (let i = 0; i <= SEG; i++) {
      const a = ((i % SEG) / SEG) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const ridge = 1 - Math.abs(fbm(x * scale + 50, z * scale + 50, 5, seed) * 2 - 1);
      const massif = noise2(x * scale * 0.45 + 9, z * scale * 0.45 + 9, seed + 7);
      const envelope = smooth(t, 0, 0.55) * (1 - 0.45 * smooth(t, 0.7, 1));
      const h = envelope * height * (0.16 + Math.pow(ridge, sharpness) * (0.4 + massif * 0.9)) * (mask ? mask(a) : 1);
      positions.push(center.x + x, base + h, center.z + z);
      uvs.push((i / SEG) * 34, t * 5 + h / 70);
      if (i < SEG && j < ROWS) {
        const k = j * (SEG + 1) + i;
        indices.push(k, k + 1, k + SEG + 1, k + 1, k + SEG + 2, k + SEG + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const colors = new Float32Array(positions.length);
  for (let k = 0; k < positions.length / 3; k++) {
    const n = noise2(positions[k * 3] * 0.05, positions[k * 3 + 2] * 0.05, seed + 3);
    colorAt(_c, positions[k * 3 + 1], Math.abs(geo.attributes.normal.getY(k)), n);
    _c.toArray(colors, k * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, material);
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// Snow settles on flat ground and high up, bare rock shows on steep faces (0 = rock, 1 = snow)
export function snowAmount(slopeY, bonus = 0) {
  return smooth(slopeY + bonus, 0.52, 0.98);
}

// Rock and snow, blended per pixel: the vertex color holds the amount of snow, and noise breaks up
// the border between the two so that it stays crisp up close
export function createSnowMaterial(map, normalMap, bumpiness, noiseScale) {
  const material = new THREE.MeshLambertMaterial({
    map, normalMap, normalScale: new THREE.Vector2(bumpiness, bumpiness), vertexColors: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.noiseMap = { value: getNoiseTexture() };
    shader.uniforms.noiseScale = { value: noiseScale };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D noiseMap;\nuniform float noiseScale;')
      .replace('#include <color_fragment>', `
        float broad = texture2D(noiseMap, vMapUv * noiseScale).r;
        float fine = texture2D(noiseMap, vMapUv * noiseScale * vec2(5.3, 4.1)).r;
        float snow = smoothstep(0.4, 0.56, vColor.r + (broad - 0.5) * 0.5 + (fine - 0.5) * 0.35);
        vec3 stone = mix(vec3(0.16, 0.17, 0.21), vec3(0.5, 0.49, 0.52), broad * 0.4 + fine * 0.6);
        diffuseColor.rgb *= mix(stone, vec3(1.55, 1.6, 1.68), snow);`);
  };
  material.customProgramCacheKey = () => 'snow';
  return material;
}

function createTuftTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  for (let i = 0; i < 34; i++) {
    const x = S * (0.2 + Math.random() * 0.6);
    const lean = (x - S / 2) * 0.55 + (Math.random() - 0.5) * 34;
    const h = S * (0.5 + Math.random() * 0.46);
    const g = ctx.createLinearGradient(0, S, 0, S - h);
    g.addColorStop(0, '#64743c');
    g.addColorStop(1, Math.random() > 0.3 ? '#cfdb98' : '#f0e2a6');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 3.4, S);
    ctx.quadraticCurveTo(x + lean * 0.25 - 2, S - h * 0.6, x + lean, S - h);
    ctx.quadraticCurveTo(x + lean * 0.25 + 3, S - h * 0.55, x + 3.4, S);
    ctx.fill();
  }
  return colorTexture(c);
}

// Clumps of tall grass beside the circuit: one instanced draw call per stretch of track
export function createGrass({ samples, startOffset, groundHeight, isClear, count, colors, minY = -Infinity, rand }) {
  const group = new THREE.Group();
  const geo = new THREE.BufferGeometry();
  const pos = [];
  const uv = [];
  const nor = [];
  const idx = [];
  for (let k = 0; k < 2; k++) {
    const a = (k / 2) * Math.PI;
    const cx = Math.cos(a) * 0.8;
    const cz = Math.sin(a) * 0.8;
    const b = k * 4;
    pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1.15, cz, -cx, 1.15, -cz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let v = 0; v < 4; v++) nor.push(0, 1, 0);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  const material = addWind(new THREE.MeshLambertMaterial({
    map: createTuftTexture(), alphaTest: 0.5, side: THREE.DoubleSide,
  }), 0.14, { tipOnly: true });

  const CHUNKS = 20;
  const perChunk = Math.floor((LITE ? count * 0.4 : count) / CHUNKS);
  const palette = colors.map((c) => new THREE.Color(c));
  for (let c = 0; c < CHUNKS; c++) {
    const mesh = new THREE.InstancedMesh(geo, material, perChunk);
    let n = 0;
    for (let i = 0; i < perChunk; i++) {
      const s = samples[Math.floor(((c + rand()) / CHUNKS) * samples.length) % samples.length];
      const side = rand() > 0.5 ? 1 : -1;
      const dist = startOffset + 1.2 + Math.pow(rand(), 1.7) * 34;
      const x = s.point.x + s.right.x * side * dist + (rand() - 0.5) * 3;
      const z = s.point.z + s.right.z * side * dist + (rand() - 0.5) * 3;
      const y = groundHeight(x, z);
      if (y < minY || !isClear(x, z, 0.8)) continue;
      const size = 0.65 + rand() * 0.75;
      _p.set(x, y - 0.06, z);
      _q.setFromAxisAngle(UP, rand() * Math.PI);
      _s.set(size, size * (0.7 + rand() * 0.6), size);
      mesh.setMatrixAt(n, _m.compose(_p, _q, _s));
      _c.copy(palette[Math.floor(rand() * palette.length)]).multiplyScalar(0.8 + rand() * 0.35);
      mesh.setColorAt(n, _c);
      n++;
    }
    if (!n) continue;
    mesh.count = n;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}

// Stepped grandstand facing local -Z. Returns the seat positions for the crowd.
export function buildGrandstand(width = 30) {
  const ROWS = 9;
  const group = new THREE.Group();
  const concrete = new THREE.MeshLambertMaterial({ color: 0x9aa3ae });
  const steel = new THREE.MeshStandardMaterial({ color: 0xe9eef4, roughness: 0.4, metalness: 0.35 });
  const seats = [];
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  for (let r = 0; r < ROWS; r++) {
    const top = 1.5 + r * 0.72;
    const z = -4.6 + r * 1.05;
    add(new THREE.BoxGeometry(width, top, 1.05), concrete, 0, top / 2, z);
    for (let x = -width / 2 + 0.6; x < width / 2 - 0.4; x += 0.72) seats.push([x, top, z + 0.12]);
  }
  add(new THREE.BoxGeometry(width, 5, 10.6), concrete, 0, -2.4, 0.05); // foundation on sloping ground
  add(new THREE.BoxGeometry(width, 9.4, 0.4), concrete, 0, 4.7, 5.2);
  add(new THREE.BoxGeometry(width + 0.2, 0.9, 0.12), steel, 0, 1.75, -5.25);
  const roof = add(new THREE.BoxGeometry(width + 2, 0.28, 11.6), steel, 0, 11.3, 0.1);
  roof.rotation.x = 0.1;
  for (const x of [-width / 2 + 0.6, -width / 6, width / 6, width / 2 - 0.6]) {
    add(new THREE.BoxGeometry(0.28, 2.6, 0.28), steel, x, 10.4, 5.0);
    add(new THREE.BoxGeometry(0.16, 10.6, 0.16), steel, x, 5.6, -4.9);
  }
  return { group, seats };
}

// Spectators: two instanced draw calls per stand. They bob along, and jump on a win.
export function createCrowd(stands, rand) {
  const group = new THREE.Group();
  const cheer = { value: 0.25 };
  const animate = (material) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = sceneTime;
      shader.uniforms.uCheer = cheer;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uCheer;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float phase = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.23))) * 43758.5) * 6.283;
          transformed.y += max(0.0, sin(uTime * (4.0 + uCheer * 4.0) + phase)) * 0.3 * uCheer;`);
    };
    material.customProgramCacheKey = () => 'crowd';
    return material;
  };
  const torso = [[0.15, 0], [0.25, 0.56], [0.06, 0.74]].map(([r, y]) => new THREE.Vector2(r, y));
  const bodyGeo = new THREE.LatheGeometry(torso, 6).scale(1, 1, 0.66);
  const headGeo = new THREE.SphereGeometry(0.14, 6, 4).scale(0.92, 1.15, 1).translate(0, 0.88, 0);
  const bodyMat = animate(new THREE.MeshLambertMaterial());
  const headMat = animate(new THREE.MeshLambertMaterial());
  const shirts = [0xe8262a, 0xffffff, 0x1f6fe0, 0xffc21a, 0x18a558, 0xff7a1a, 0x20262f, 0xe04fa0, 0x7fd3ff];
  const skins = [0xf2c9a5, 0xd9a57b, 0xa8714a, 0x6f4630, 0xeab78f];
  for (const seats of stands) {
    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, seats.length);
    const heads = new THREE.InstancedMesh(headGeo, headMat, seats.length);
    let n = 0;
    for (const matrix of seats) {
      if (rand() < (LITE ? 0.55 : 0.14)) continue; // empty seats
      bodies.setMatrixAt(n, matrix);
      heads.setMatrixAt(n, matrix);
      bodies.setColorAt(n, _c.setHex(shirts[Math.floor(rand() * shirts.length)]));
      heads.setColorAt(n, _c.setHex(skins[Math.floor(rand() * skins.length)]));
      n++;
    }
    for (const mesh of [bodies, heads]) {
      mesh.count = n;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  return { group, setCheer: (v) => { cheer.value = v; } };
}

let glowTexture = null;
export function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.18)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.04)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.userData.shared = true;
  return glowTexture;
}

function glowMaterial(size) {
  return new THREE.PointsMaterial({
    map: getGlowTexture(), size, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  });
}

// Soft halos around fixed lights: a bloom look without a full-screen post-processing pass
export function createHalos(points, size) {
  const positions = new Float32Array(points.length * 3);
  const colors = new Float32Array(points.length * 3);
  points.forEach(({ position, color, strength = 1 }, i) => {
    position.toArray(positions, i * 3);
    _c.set(color).multiplyScalar(strength).toArray(colors, i * 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const halos = new THREE.Points(geo, glowMaterial(size));
  halos.renderOrder = 5;
  return halos;
}

// Head and tail light glow for all vehicles at night, in a single draw call
export class VehicleGlow {
  constructor(scene, maxVehicles = 24) {
    this.max = maxVehicles * 4;
    const geo = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(this.max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colors = new THREE.BufferAttribute(new Float32Array(this.max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.positions);
    geo.setAttribute('color', this.colors);
    this.points = new THREE.Points(geo, glowMaterial(2.6));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.visible = false;
    scene.add(this.points);
    this.count = 0;
  }

  add(pos, yaw, halfLength, halfWidth, height, brake, cam) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const dx = cam.x - pos.x;
    const dz = cam.z - pos.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 2) return; // seen from inside
    const facing = (dx * fx + dz * fz) / distance; // > 0: seen from the front
    const front = facing > 0;
    const strength = Math.min(1, Math.abs(facing) * 1.4);
    const r = front ? 0.85 * strength : (brake ? 1.0 : 0.42) * strength;
    const g = front ? 0.92 * strength : 0.03 * strength;
    const b = front ? 1.0 * strength : 0.04 * strength;
    const along = (halfLength + 0.12) * (front ? 1 : -1);
    for (const side of [-1, 1]) {
      if (this.count >= this.max) return;
      this.positions.setXYZ(this.count, pos.x + fx * along - fz * side * halfWidth, pos.y + height, pos.z + fz * along + fx * side * halfWidth);
      this.colors.setXYZ(this.count, r, g, b);
      this.count++;
    }
  }

  update(active, racers, traffic, camera) {
    this.points.visible = active;
    if (!active) return;
    this.count = 0;
    for (const r of racers) this.add(r.pos, r.yaw, 2.3, 0.72, 0.74, r.braking, camera.position);
    for (const v of traffic) this.add(v.pos, v.yaw, v.type.length * 0.5, v.type.width * 0.34, 0.72, v.braking || v.wrecked, camera.position);
    this.points.geometry.setDrawRange(0, this.count);
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
  }
}

// Far-away city silhouette with lit windows, drawn on the inside of one cylinder
export function createSkyline(def) {
  const W = 4096;
  const H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const accents = ['#00e5ff', '#ff2fa8', '#ffd27a'];
  for (const [layer, shade] of [[0, '#1c2350'], [1, '#121836']]) {
    let x = 0;
    while (x < W) {
      const w = 26 + Math.random() * 62;
      const cluster = 0.45 + 0.55 * noise2(x * 0.006, layer * 5, 5);
      const h = (50 + Math.random() * 150) * cluster * (layer ? 0.75 : 1.15);
      ctx.fillStyle = shade;
      ctx.fillRect(x, H - h, w, h);
      if (Math.random() > 0.7) ctx.fillRect(x + w / 2 - 1.5, H - h - 20, 3, 20);
      const tint = accents[Math.floor(Math.random() * accents.length)];
      if (Math.random() > 0.72) {
        ctx.fillStyle = tint;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x, H - h, w, 2.5);
      }
      for (let wy = H - h + 7; wy < H - 4; wy += 7) {
        for (let wx = x + 4; wx < x + w - 5; wx += 7) {
          if (Math.random() < 0.58) continue;
          ctx.globalAlpha = 0.25 + Math.random() * 0.6;
          ctx.fillStyle = Math.random() > 0.9 ? tint : Math.random() > 0.45 ? '#ffd9a0' : '#8fc4ff';
          ctx.fillRect(wx, wy, 3, 3.5);
        }
      }
      ctx.globalAlpha = 1;
      x += w + (Math.random() > 0.8 ? Math.random() * 40 : 1);
    }
  }
  const tex = colorTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(620, 620, 130, 64, 1, true),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, alphaTest: 0.5, fog: false, color: 0xb9bfe6 })
  );
  mesh.position.set(def.center.x, 58 + def.waterY, def.center.z);
  return mesh;
}

// Vertical neon signs for the towers, packed into one texture so they share a material
const SIGNS_CITY = [['HOTEL', '#ff2fa8'], ['ARCADE', '#00e5ff'], ['NITRO', '#ffd000'], ['CLUB 9', '#a56bff'], ['DINER', '#ff5a36'], ['HARBOR', '#2dffb3'], ['RADIO', '#ff2fa8'], ['MOTEL', '#00e5ff']];
const SIGNS_TOKYO = [['ホテル', '#ff2fa8'], ['ラーメン', '#ff5a36'], ['カラオケ', '#00e5ff'], ['スシバー', '#ffd000'], ['シンジュク', '#a56bff'], ['ゲーム', '#2dffb3'], ['サウナ', '#ff2f3f'], ['クスリ', '#4dff6a']];

export function createNeonSigns(def) {
  const signs = def.rainy ? SIGNS_TOKYO : SIGNS_CITY;
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');
  signs.forEach(([text, color], i) => {
    const x = i * 128;
    ctx.fillStyle = '#0a0c18';
    ctx.fillRect(x, 0, 128, 512);
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 11, 11, 106, 490);
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#ffffff';
    const chars = [...text];
    const step = 460 / chars.length;
    ctx.font = `900 ${Math.min(84, step * 0.86)}px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chars.forEach((ch, k) => {
      ctx.fillText(ch, x + 64, 26 + step * (k + 0.5));
    });
    ctx.shadowBlur = 0;
  });
  const material = new THREE.MeshBasicMaterial({ map: colorTexture(c) });
  return {
    material,
    colors: signs.map(([, color]) => color),
    build(index, width, height) {
      const geo = new THREE.BoxGeometry(width, height, 0.5);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / signs.length);
      return new THREE.Mesh(geo, material);
    },
  };
}

// Corrugated steel for shipping containers (tinted by the material color)
export function createContainerTexture() {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 10) {
    const g = ctx.createLinearGradient(x, 0, x + 10, 0);
    g.addColorStop(0, '#8a8a8a');
    g.addColorStop(0.35, '#ffffff');
    g.addColorStop(0.7, '#c4c4c4');
    g.addColorStop(1, '#7a7a7a');
    ctx.fillStyle = g;
    ctx.fillRect(x, 8, 10, 112);
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(70,45,25,${Math.random() * 0.2})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 128, 2 + Math.random() * 5, 6 + Math.random() * 26);
  }
  return colorTexture(c, true);
}

// Runoff strip beside the road: grain, painted stripes and drifts of sand or snow at the barrier
export function createShoulderTexture(def) {
  const W = 1024;
  const H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const day = def.theme === 'day';
  const alpine = def.theme === 'alpine';
  ctx.fillStyle = day ? '#8f8a80' : alpine ? '#767e88' : '#1d2230';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 26000; i++) {
    const v = Math.random();
    ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${v * 0.12})` : `rgba(0,0,0,${0.06 + v * 0.2})`;
    ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  // The road covers the middle, only this many pixels on each side are visible
  const visible = (def.shoulderWidth / (def.roadWidth + def.shoulderWidth * 2)) * W;
  const band = day ? 'rgba(20,92,160,0.82)' : alpine ? 'rgba(20,84,156,0.7)' : null;
  for (const left of [true, false]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left ? 0 : W - visible, 0, visible, H);
    ctx.clip();
    if (band) {
      // Painted run-off with worn white borders
      const x0 = left ? visible * 0.4 : W - visible * 0.72;
      const w = visible * 0.32;
      ctx.fillStyle = band;
      ctx.fillRect(x0, 0, w, H);
      ctx.fillStyle = 'rgba(240,244,248,0.85)';
      ctx.fillRect(x0 - 7, 0, 7, H);
      ctx.fillRect(x0 + w, 0, 7, H);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(90,90,90,${Math.random() * 0.35})`;
        ctx.fillRect(x0 - 8 + Math.random() * (w + 16), Math.random() * H, 2 + Math.random() * 3, 4 + Math.random() * 26);
      }
    } else {
      ctx.fillStyle = def.curbA;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(left ? visible * 0.42 : W - visible * 0.42 - 5, 0, 5, H);
      ctx.globalAlpha = 1;
    }
    if (day || alpine) {
      for (let i = 0; i < 150; i++) {
        const y = (i / 150) * H;
        const reach = visible * (0.1 + 0.2 * fbm((i / 150) * 8, left ? 3 : 9, 3, 21, 8)) * 2;
        const g = ctx.createLinearGradient(left ? 0 : W, 0, left ? reach : W - reach, 0);
        const tone = day ? '222,200,150' : '238,244,250';
        g.addColorStop(0, `rgba(${tone},0.95)`);
        g.addColorStop(1, `rgba(${tone},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(left ? 0 : W - reach, y, reach, H / 150 + 1);
      }
    }
    ctx.restore();
  }
  const tex = colorTexture(c);
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Hot-air balloons over the bay and sailing boats on it
export function createBalloonsAndBoats(def, sea) {
  const group = new THREE.Group();
  const stripes = [['#ff3b30', '#ffffff'], ['#ffc21a', '#1f6fe0'], ['#18a558', '#fff3d0'], ['#ff7a1a', '#7a2ff0']];
  const balloonMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const basketMat = new THREE.MeshLambertMaterial({ color: 0x6b4526 });
  const profile = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    profile.push(new THREE.Vector2(i === 14 ? 0 : Math.max(0.16, Math.sin(Math.pow(t, 1.4) * Math.PI)), -1.45 + t * 2.5));
  }
  [[-0.5, 330, 95, 17], [0.35, 420, 130, 19], [0.85, 290, 80, 14], [2.4, 380, 120, 17]].forEach(([angle, dist, y, size], i) => {
    const geo = new THREE.LatheGeometry(profile, 32).toNonIndexed();
    geo.computeVertexNormals();
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v += 3) {
      const a = Math.atan2(pos.getZ(v) + pos.getZ(v + 1) + pos.getZ(v + 2), pos.getX(v) + pos.getX(v + 1) + pos.getX(v + 2));
      _c.set(stripes[i][Math.floor(((a + Math.PI) / (Math.PI * 2)) * 16) % 2]);
      for (let k = 0; k < 3; k++) _c.toArray(colors, (v + k) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const a = Math.atan2(sea.y, sea.x) + angle;
    const x = def.center.x + Math.cos(a) * dist;
    const z = def.center.z + Math.sin(a) * dist;
    const balloon = new THREE.Mesh(geo, balloonMat);
    balloon.scale.setScalar(size);
    balloon.position.set(x, y, z);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(size * 0.2, size * 0.16, size * 0.2), basketMat);
    basket.position.set(x, y - size * 1.72, z);
    group.add(balloon, basket);
  });

  const sailMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.5 });
  for (let i = 0; i < 9; i++) {
    const a = Math.atan2(sea.y, sea.x) + (i / 8 - 0.5) * 1.9;
    const dist = 300 + ((i * 97) % 170);
    const boat = new THREE.Group();
    const sail = new THREE.BufferGeometry();
    sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.2, -3.6, 0, 1.2, 0.4, 0, 12, 0.2, 0, 1.2, 0.9, 0, 1.2, 4, 0, 10, 0.5], 3));
    sail.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
    sail.computeVertexNormals();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.6, 8.5, 8).rotateX(Math.PI / 2).scale(1, 0.7, 1), hullMat);
    hull.position.y = 0.5;
    boat.add(new THREE.Mesh(sail, sailMat), hull);
    boat.position.set(def.center.x + Math.cos(a) * dist, def.waterY, def.center.z + Math.sin(a) * dist);
    boat.rotation.y = i * 1.7;
    group.add(boat);
  }
  return group;
}

// Small Mediterranean villas. Every house shares two materials, so all of them merge together.
export function createHouseKit() {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(120,100,70,${Math.random() * 0.06})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 128, 14, 5);
  }
  for (let x = 0; x < 4; x++) {
    for (let y = 0; y < 2; y++) {
      const wx = 20 + x * 62;
      const wy = 18 + y * 60;
      ctx.fillStyle = '#4f7fa0';
      ctx.fillRect(wx - 9, wy, 9, 34);
      ctx.fillRect(wx + 22, wy, 9, 34);
      ctx.fillStyle = '#22303f';
      ctx.fillRect(wx, wy, 22, 34);
      ctx.fillStyle = '#e9edf0';
      ctx.fillRect(wx + 10, wy, 2, 34);
      ctx.fillRect(wx, wy + 16, 22, 2);
    }
  }
  const wallMat = new THREE.MeshLambertMaterial({ map: colorTexture(c), vertexColors: true });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xc2603a });
  const tones = ['#ffffff', '#fbeed6', '#f7d9bd', '#f3e3c0'];
  return (rand) => {
    const house = new THREE.Group();
    const tone = _c.set(tones[Math.floor(rand() * tones.length)]).toArray();
    const block = (w, h, d, x, z) => {
      const geo = new THREE.BoxGeometry(w, h + 6, d);
      // Windows only above ground, the rest of the wall is a foundation for sloping terrain
      const uv = geo.attributes.uv;
      const colors = new Float32Array(uv.count * 3);
      for (let i = 0; i < uv.count; i++) {
        if (uv.getY(i) === 0) uv.setY(i, -6 / h);
        colors.set(tone, i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const walls = new THREE.Mesh(geo, wallMat);
      walls.position.set(x, h / 2 - 3, z);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).scale(w * 1.14, 2.1, d * 1.14).toNonIndexed(), roofMat);
      roof.geometry.computeVertexNormals();
      roof.position.set(x, h + 1.02, z);
      for (const m of [walls, roof]) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
      house.add(walls, roof);
    };
    const w = 8 + rand() * 4;
    const h = 5.5 + rand() * 3;
    block(w, h, 7.5, 0, 0);
    if (rand() > 0.4) block(5.5, h * 0.62, 6, w * 0.5 + 2.4, 0.6);
    return house;
  };
}

// Craggy boulder: flat facets displaced by noise, with snow on the upward ones
export function createBoulderGeometry(radius, rand) {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  const seed = Math.floor(rand() * 1000);
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i).divideScalar(radius);
    const n = noise2(_p.x * 1.6 + 9, _p.y * 1.6 + _p.z * 1.9 + 9, seed) * 0.62 + noise2(_p.x * 3.7 + _p.z * 2.1 + 20, _p.y * 3.7 + 20, seed + 1) * 0.3;
    _p.multiplyScalar(radius * (0.52 + n * 0.85));
    pos.setXYZ(i, _p.x * 1.2, _p.y * 0.82, _p.z);
  }
  geo.computeVertexNormals();
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const snow = smooth(geo.attributes.normal.getY(i), 0.5, 0.8);
    colors.set([0.55 + snow * 1.8, 0.61 + snow * 2.1, 0.78 + snow * 2.5], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}
