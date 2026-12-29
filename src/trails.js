import * as THREE from 'three';

// Streaks that the lamps of the cars draw into the night, like in a photo with a long exposure

const POINTS = 26; // per streak
const SPACING = 1.05; // meters between them
const EXPOSURE = 0.42; // seconds: how long a streak stays
const JUMP = 14; // meters. A car that moves further than this in one frame was put somewhere else.

export class LightTrails {
  constructor(scene, cars) {
    this.streaks = [];
    const count = cars * 2 * POINTS * 2;
    const attribute = (size) => new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
    this.position = attribute(3);
    this.ahead = attribute(3);
    this.light = attribute(4); // color, and how much of it is left there
    this.heat = attribute(1); // white in the middle
    const side = new THREE.BufferAttribute(new Float32Array(count), 1);
    const indices = [];
    for (let i = 0; i < count; i++) side.setX(i, i % 2 ? 1 : -1);
    for (let s = 0; s < cars * 2; s++) {
      for (let i = 0; i < POINTS - 1; i++) {
        const a = (s * POINTS + i) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('ahead', this.ahead);
    geometry.setAttribute('light', this.light);
    geometry.setAttribute('heat', this.heat);
    geometry.setAttribute('side', side);
    geometry.setIndex(indices);
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec3 ahead;
        attribute vec4 light;
        attribute float side;
        attribute float heat;
        varying vec4 vLight;
        varying float vSide;
        varying float vHeat;
        void main() {
          vec4 here = modelViewMatrix * vec4(position, 1.0);
          vec3 along = (modelViewMatrix * vec4(ahead, 1.0)).xyz - here.xyz;
          // Always as wide as seen from here, and never thinner than about a pixel and a half
          float width = max(0.09, -here.z * 0.0012) * (0.45 + 0.55 * light.w);
          here.xyz += normalize(cross(along, here.xyz) + vec3(0.0, 1e-5, 0.0)) * side * width;
          vLight = light;
          vHeat = heat;
          vSide = side;
          gl_Position = projectionMatrix * here;
        }`,
      fragmentShader: `
        varying vec4 vLight;
        varying float vSide;
        varying float vHeat;
        void main() {
          float middle = 1.0 - abs(vSide);
          float core = smoothstep(0.55, 1.0, middle);
          gl_FragColor = vec4(vLight.rgb * (middle * middle * 0.8 + core * 0.6) * vLight.w + vec3(0.7, 0.55, 0.5) * core * vHeat, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    for (let i = 0; i < cars * 2; i++) this.streaks.push({ path: new Float32Array(POINTS * 3), length: 0 });
    scene.add(this.mesh);
  }

  clear() {
    for (const streak of this.streaks) streak.length = 0;
    this.mesh.visible = false;
  }

  // `cars`: [{ pos, yaw, speed, back, side, height, color: [r, g, b], heat }], `heat` is the white in the middle
  update(cars) {
    if (!cars.length) {
      this.clear();
      return;
    }
    this.mesh.visible = true;
    this.streaks.forEach((streak, i) => {
      const car = cars[i >> 1];
      if (car) this.#follow(streak, i, car, i % 2 ? 1 : -1);
      else {
        streak.length = 0;
        this.#hide(i);
      }
    });
    for (const attribute of [this.position, this.ahead, this.light, this.heat]) attribute.needsUpdate = true;
  }

  #follow(streak, index, car, side) {
    const { path } = streak;
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const x = car.pos.x - fx * car.back - fz * side * car.side;
    const y = car.pos.y + car.height;
    const z = car.pos.z - fz * car.back + fx * side * car.side;

    // The first point is the lamp itself, and it leaves one behind every meter
    if (streak.length && Math.hypot(x - path[0], z - path[2]) > JUMP) streak.length = 0;
    if (streak.length < 2) streak.length = 1;
    if (streak.length === 1 || Math.hypot(x - path[3], y - path[4], z - path[5]) > SPACING) {
      path.copyWithin(3, 0, (POINTS - 1) * 3);
      streak.length = Math.min(POINTS, streak.length + 1);
      if (streak.length === 2) path.set([x - fx * 0.02, y, z - fz * 0.02], 3);
    }
    path[0] = x;
    path[1] = y;
    path[2] = z;

    const reach = Math.min((POINTS - 2) * SPACING, Math.max(0.01, car.speed * EXPOSURE));
    let far = 0;
    for (let i = 0; i < POINTS; i++) {
      const k = Math.min(i, streak.length - 1) * 3;
      const before = Math.max(0, k - 3);
      if (k && i < streak.length) far += Math.hypot(path[k] - path[before], path[k + 1] - path[before + 1], path[k + 2] - path[before + 2]);
      const fade = i < streak.length ? Math.max(0, 1 - far / reach) : 0;
      const left = fade ** 1.7;
      // Ahead of the lamp itself the streak goes on the way the car points
      const ax = k ? path[before] : x + fx;
      const ay = k ? path[before + 1] : y;
      const az = k ? path[before + 2] : z + fz;
      for (let edge = 0; edge < 2; edge++) {
        const v = (index * POINTS + i) * 2 + edge;
        this.position.setXYZ(v, path[k], path[k + 1], path[k + 2]);
        this.ahead.setXYZ(v, ax, ay, az);
        this.light.setXYZW(v, ...car.color, left);
        this.heat.setX(v, car.heat * left * fade);
      }
    }
  }

  #hide(index) {
    for (let v = index * POINTS * 2; v < (index + 1) * POINTS * 2; v++) {
      this.light.setXYZW(v, 0, 0, 0, 0);
      this.heat.setX(v, 0);
    }
  }
}
