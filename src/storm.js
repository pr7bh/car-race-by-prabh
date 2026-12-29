import * as THREE from 'three';
import { MIRRORED } from './wetroad.js';

// Lightning behind the city, and the thunder that arrives a moment later

const SPEED_OF_SOUND = 343; // meters per second
const CLOUDS = 310; // meters above the ground
const TRUNK = 64; // pieces of the main channel, a power of two like the next one
const TWIG = 16; // pieces of a branch
const TWIGS = 6;

// One stroke of current: there at once, and gone again after `fall` seconds
const stroke = (age, power, fall) => (age < 0 ? 0 : power * Math.min(1, age / 0.03) * Math.exp(-Math.max(0, age - 0.03) / fall));

// A jagged line of x, y pairs: its middle is moved aside, then the middle of each half, and so on
function zigzag(pieces, x0, y0, x1, y1, sway) {
  const line = new Float32Array((pieces + 1) * 2);
  line.set([x0, y0], 0);
  line.set([x1, y1], pieces * 2);
  for (let step = pieces; step > 1; step /= 2) {
    for (let i = step / 2; i < pieces; i += step) {
      const a = (i - step / 2) * 2;
      const b = (i + step / 2) * 2;
      line[i * 2] = (line[a] + line[b]) / 2 + (Math.random() - 0.5) * sway;
      line[i * 2 + 1] = (line[a + 1] + line[b + 1]) / 2 + (Math.random() - 0.5) * sway * 0.4;
    }
    sway /= 1.9;
  }
  return line;
}

export class Storm {
  // `sky`: uniforms of the sky, `lamp`: the light that comes from the whole sky
  constructor(group, { sky, lamp, rain }) {
    this.sky = sky;
    this.lamp = lamp;
    this.rain = rain;
    this.dim = { lamp: lamp.intensity, rain: rain.material.opacity };
    this.onThunder = null; // (kind, pan) => {}, kind: 0 (close) to 2 (far away)
    this.claps = []; // on their way
    this.wait = 2.5 + Math.random() * 2;
    this.age = Infinity;
    this.inClouds = false;
    this.bolt = this.#createBolt();
    group.add(this.bolt);
  }

  // `calm`: a soft glow in the clouds instead of flashes
  update(dt, camera, calm) {
    this.wait -= dt;
    if (this.wait < 0) this.#strike(camera);
    this.age += dt;

    let light;
    if (calm) light = this.age < 1.6 ? 0.3 * Math.sin((this.age / 1.6) * Math.PI) ** 2 : 0;
    else if (this.inClouds) light = stroke(this.age, 0.35, 0.09) + stroke(this.age - 0.24, 0.5, 0.26);
    else light = stroke(this.age, 1, 0.055) + stroke(this.age - 0.14, 0.8, 0.17); // the second one takes the same way
    if (light < 0.002) light = 0;
    this.sky.flash.value = light;
    this.lamp.intensity = this.dim.lamp * (1 + 4 * light);
    this.rain.material.opacity = Math.min(1, this.dim.rain * (1 + light));
    this.bolt.visible = !calm && !this.inClouds && light > 0;
    this.bolt.material.uniforms.power.value = Math.min(1, light * 1.3);
    this.bolt.material.uniforms.reach.value = this.age / 0.04;

    for (const clap of this.claps) {
      clap.wait -= dt;
      if (clap.wait <= 0) this.onThunder?.(clap.kind, clap.pan);
    }
    this.claps = this.claps.filter((clap) => clap.wait > 0);
  }

  #strike(camera) {
    this.wait = 8 + Math.random() * 11;
    this.age = 0;
    this.inClouds = Math.random() < 0.3;
    const distance = this.inClouds ? 750 + Math.random() * 450 : 390 + Math.random() * 190;
    // Somewhere in the picture
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    const aside = (Math.random() * 2 - 1) * half * 0.7;
    const { elements } = camera.matrixWorld;
    const angle = Math.atan2(-elements[8], -elements[10]) + aside;
    const x = Math.sin(angle) * distance;
    const z = Math.cos(angle) * distance;
    this.sky.flashDir.value.set(x, CLOUDS * 0.8, z).normalize();
    this.claps.push({ wait: distance / SPEED_OF_SOUND, kind: this.inClouds ? 2 : distance < 470 ? 0 : 1, pan: -Math.sin(aside) * 0.6 });
    if (this.inClouds) return;
    this.bolt.position.set(elements[12] + x, 0, elements[14] + z);
    this.bolt.rotation.y = angle + Math.PI;
    this.#shape();
  }

  // Every bolt looks different
  #shape() {
    const { position, light, start } = this.bolt.geometry.attributes;
    let v = 0;
    const draw = (line, width, from, to, bright) => {
      const pieces = line.length / 2 - 1;
      for (let i = 0; i <= pieces; i++) {
        const a = Math.max(0, i - 1) * 2;
        const b = Math.min(pieces, i + 1) * 2;
        const dx = line[b] - line[a];
        const dy = line[b + 1] - line[a + 1];
        const length = Math.hypot(dx, dy) || 1;
        const t = i / pieces;
        const thin = from ? 1 - t * 0.7 : 1;
        for (const side of [-1, 1]) {
          position.setXYZ(v, line[i * 2] - (dy / length) * side * width * thin, line[i * 2 + 1] + (dx / length) * side * width * thin, 0);
          light.setX(v, from ? bright * (1 - t) : bright);
          start.setX(v, from + (to - from) * t);
          v++;
        }
      }
    };
    const trunk = zigzag(TRUNK, (Math.random() - 0.5) * 160, CLOUDS, 0, -10, 75);
    draw(trunk, 7, 0, 1, 1);
    for (let i = 0; i < TWIGS; i++) {
      const from = 0.08 + ((i + Math.random()) / TWIGS) * 0.6;
      const k = Math.round(from * TRUNK) * 2;
      const length = trunk[k + 1] * (0.3 + Math.random() * 0.4);
      const lean = (0.45 + Math.random() * 0.6) * (Math.random() < 0.5 ? -1 : 1);
      draw(zigzag(TWIG, trunk[k], trunk[k + 1], trunk[k] + Math.sin(lean) * length, trunk[k + 1] - Math.cos(lean) * length, length * 0.24), 4, from, from + 0.4, 0.6);
    }
    for (const attribute of [position, light, start]) attribute.needsUpdate = true;
  }

  #createBolt() {
    const count = (TRUNK + 1 + TWIGS * (TWIG + 1)) * 2;
    const geometry = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['light', 1], ['start', 1], ['side', 1]]) {
      geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
    }
    const indices = [];
    let first = 0;
    for (const pieces of [TRUNK, ...Array(TWIGS).fill(TWIG)]) {
      for (let i = 0; i < pieces; i++) {
        const a = first + i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      first += (pieces + 1) * 2;
    }
    geometry.setIndex(indices);
    for (let i = 0; i < count; i++) geometry.attributes.side.setX(i, i % 2 ? 1 : -1);
    const bolt = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { power: { value: 0 }, reach: { value: 0 } },
      vertexShader: `
        attribute float light, start, side;
        varying float vLight, vStart, vSide;
        void main() {
          vLight = light;
          vStart = start;
          vSide = side;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float power, reach;
        varying float vLight, vStart, vSide;
        void main() {
          float middle = 1.0 - abs(vSide);
          float core = smoothstep(0.7, 0.92, middle);
          float there = step(vStart, reach); // it grows down from the clouds
          gl_FragColor = vec4((vec3(0.22, 0.34, 1.0) * middle * middle * middle * 0.5 + core) * vLight * there * power, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    bolt.frustumCulled = false;
    bolt.visible = false;
    bolt.layers.enable(MIRRORED);
    return bolt;
  }
}
