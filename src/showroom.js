import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { getPBRSet, loadCarModel } from './assets.js';
import { CAR_SPECS, createCarMesh } from './cars.js';
import { createFlag } from './flag.js';
import { POLE, spawnStarter } from './marshal.js';
import { getGlowTexture, LITE } from './scenery.js';
import { getNoiseTexture } from './sky.js';

// The scene behind the menu, set up like the cover of a racing game: the race starter on wet asphalt
// at night, the three cars around her and a city skyline far behind, out of focus.

const PERSON = 1.09; // the same scale as the cars
const EXPOSURE = 1.02;
const BLACKOUT = 0.16; // seconds in the dark while the cars change places

// Where the cars stand. The selected one takes the first place.
const PLACES = [
  { x: 2.2, z: -0.75, yaw: -0.5 },
  { x: -2.7, z: -1.6, yaw: 0.62 },
  { x: 0.35, z: -6.4, yaw: 0.06 },
];
// Where she stands: between the cars, or in the garage beside the car on show (behind its nose on
// upright screens, which are too narrow for both)
const STANDS = {
  middle: { x: 0, z: 1.15, yaw: 0.1 },
  beside: { x: 4.15, z: -0.7, yaw: -0.1 },
  behind: { x: 1.15, z: -2.7, yaw: 0.12 },
};

// Camera positions. `shift`: where the subject sits, away from the middle of the picture (in parts
// of its width and height), which leaves room for the menu. Upright screens get their own.
const SHOTS = {
  home: {
    wide: { eye: [-0.35, 1.0, 9.1], look: [0.2, 1.03, 0], fov: 25, shift: [0.17, 0] },
    tall: { eye: [0, 1.3, 11.5], look: [0, 0.95, 0], fov: 27, shift: [0, 0.17] },
  },
  garage: {
    wide: { eye: [2.9, 1.05, 8.2], look: [2.75, 0.85, 0], fov: 26, shift: [0.185, 0.03] },
    tall: { eye: [2.5, 1.25, 12.8], look: [1.95, 0.95, 0], fov: 28, shift: [0, 0.19] },
  },
  setup: {
    wide: { eye: [-2.4, 0.8, 7.2], look: [0.2, 1.05, 0], fov: 27, shift: [0.16, 0] },
    tall: { eye: [-1.6, 1.1, 12], look: [0, 0.95, 0], fov: 27, shift: [0, 0.24] },
  },
};

// Lamps of each car, seen from its middle: x (to both sides), y, z
const LAMPS = {
  viper: [0.76, 0.68, 2.1],
  apex911: [0.7, 0.68, 2.0],
  valkyrie: [0.78, 0.62, 2.05],
};

// Parts that do not show in the wet road
const HIDDEN_PARTS = /leather|interior|carpet|carbon|floormat|dashboard|panel|hardware|mechanical|brake|disc|logo|license|chrome/i;
const DIRECT_ONLY = 1; // layer of objects without a mirror image

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _look = new THREE.Vector3();
const { damp, lerp, smoothstep } = THREE.MathUtils;

const canvasTexture = (width, height, draw) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  return new THREE.CanvasTexture(canvas);
};

// Thin horizontal streak, the way a bright lamp flares in a film camera
const createStreakTexture = () => canvasTexture(256, 32, (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = Math.abs(x / (w - 1) - 0.5) * 2;
      const v = Math.abs(y / (h - 1) - 0.5) * 2;
      const light = (1 - u) ** 2.6 * Math.exp(-((v * (3.2 + u * 5)) ** 2));
      image.data.set([255, 255, 255, 255 * light], (y * w + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
});

// Rounded rectangle with soft edges
const createShadeTexture = () => canvasTexture(64, 128, (ctx, w, h) => {
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = Math.max(0, Math.abs(x / (w - 1) - 0.5) * 2 - 0.42) / 0.58;
      const v = Math.max(0, Math.abs(y / (h - 1) - 0.5) * 2 - 0.6) / 0.4;
      image.data.set([255, 255, 255, 250 * smoothstep(1 - Math.hypot(u, v), 0, 0.8)], (y * w + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
});

// The two pictures of the city. They are small, so they are fetched before the big files, not after them.
export function loadCity() {
  const ready = [];
  const [skyline, around] = ['/menu/skyline.webp', '/menu/city-env.webp'].map((url) => {
    let texture;
    ready.push(new Promise((done) => { texture = new THREE.TextureLoader().load(url, done, undefined, () => done()); }));
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
  return { skyline, around, ready: Promise.all(ready) };
}

// What the paint reflects: the city all around, and long studio lights overhead and at the sides
function createReflections(pmrem, city) {
  const scene = new THREE.Scene();
  const parts = [];
  const add = (geometry, material, place) => {
    const mesh = new THREE.Mesh(geometry, material);
    place?.(mesh);
    parts.push(geometry, material);
    scene.add(mesh);
  };
  const lamp = (color, power) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
  if (city) {
    const material = new THREE.MeshBasicMaterial({ map: city, color: new THREE.Color(0.75, 0.78, 1), side: THREE.BackSide });
    add(new THREE.SphereGeometry(50, 32, 16), material, (m) => { m.rotation.y = 1.9; });
  }
  add(new THREE.PlaneGeometry(1.1, 22), lamp('#fff3e2', 7), (m) => { m.position.set(-3.4, 8, 0); m.rotation.x = Math.PI / 2; });
  add(new THREE.PlaneGeometry(0.7, 22), lamp('#dfeaff', 6), (m) => { m.position.set(3.2, 8, 0); m.rotation.x = Math.PI / 2; });
  add(new THREE.PlaneGeometry(9, 1.1), lamp('#ffe9d2', 1.7), (m) => { m.position.set(-5, 4.2, 13); });
  add(new THREE.PlaneGeometry(0.8, 7), lamp('#ff2a23', 8), (m) => { m.position.set(-12, 3, -2); m.rotation.y = Math.PI / 2; });
  add(new THREE.PlaneGeometry(1.2, 6), lamp('#5aa2ff', 5), (m) => { m.position.set(12, 3, -3); m.rotation.y = Math.PI / 2; });
  const target = pmrem.fromScene(scene, 0, 0.1, 100);
  parts.forEach((part) => part.dispose());
  return target.texture;
}

// Wet asphalt. A mirror image of the scene lies in the puddles and shimmers in the damp road around them.
function createFloor(camera) {
  const geometry = new THREE.PlaneGeometry(90, 90);
  const mirror = new Reflector(geometry, { textureWidth: LITE ? 512 : 768, textureHeight: LITE ? 512 : 480, multisample: 0 });
  const mirrorMatrix = mirror.material.uniforms.textureMatrix.value;
  mirror.material.dispose();
  // The road blurs the image, so it can be small, without the insides of the cars, and a frame old:
  // it is looked up by place, a moving camera does not shift it
  mirror.getReflectionCamera(camera).layers.set(0);
  const draw = mirror.onBeforeRender;
  mirror.userData.fresh = false;
  mirror.onBeforeRender = (...args) => {
    if (!mirror.userData.fresh) draw.apply(mirror, args);
    mirror.userData.fresh = !mirror.userData.fresh;
  };

  const { map, normalMap } = getPBRSet('asphalt', 5, 5);
  const material = new THREE.MeshPhongMaterial({ map, normalMap, color: 0x5b6070, specular: 0x1c1f26, shininess: 18 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      mirrorMap: { value: mirror.getRenderTarget().texture },
      mirrorMatrix: { value: mirrorMatrix },
      noiseMap: { value: getNoiseTexture() },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 mirrorMatrix;\nvarying vec4 vMirror;\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMirror = mirrorMatrix * vec4(position, 1.0);\nvGround = position.xy;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv *= 5.0;\nvNormalMapUv *= 5.0;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D mirrorMap;\nuniform sampler2D noiseMap;\nvarying vec4 vMirror;\nvarying vec2 vGround;')
      .replace('#include <opaque_fragment>', `
        float puddle = texture2D(noiseMap, vGround * 0.031 + 0.37).r * 0.72 + texture2D(noiseMap, vGround * 0.13).r * 0.28;
        puddle = smoothstep(0.42, 0.56, puddle);
        vec2 at = vMirror.xy / vMirror.w + mapN.xy * mix(0.022, 0.0025, puddle);
        float smear = mix(0.05, 0.006, puddle);
        vec3 image = vec3(0.0);
        float total = 0.0;
        // Shifted a little for every pixel, so the copies blur into each other
        float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
        for (int i = -3; i <= 3; i++) {
          float f = (float(i) + shift) / 3.0;
          float w = 1.0 - 0.75 * abs(f);
          image += min(texture2D(mirrorMap, at + vec2(f * smear * 0.18, f * smear)).rgb, vec3(4.0)) * w;
          total += w;
        }
        float facing = abs(dot(normalize(vViewPosition), normalize(vNormal)));
        float shine = mix(0.42, 1.0, puddle) * (0.06 + 0.94 * pow(1.0 - facing, 4.0));
        outgoingLight = mix(outgoingLight * mix(1.0, 0.45, puddle), image / total, clamp(shine, 0.0, 1.0));
        #include <opaque_fragment>`);
  };
  mirror.material = material;
  mirror.rotation.x = -Math.PI / 2;
  mirror.receiveShadow = true;
  return mirror;
}

// Slanted light tubes behind the cars
function createTubes() {
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry(0.09, 1, 0.09);
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff0f0a).multiplyScalar(1.25), fog: false });
  const white = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf3f6ff).multiplyScalar(1.6), fog: false });
  const halo = getGlowTexture();
  for (const [x, z, height, material, tint] of [
    [-4.9, -9, 2.7, white, 0xcfdcff], [-4.1, -9, 2.7, red, 0xff1a14], [-3.3, -9, 2.7, red, 0xff1a14],
    [3.9, -9, 2.7, red, 0xff1a14], [4.7, -9, 2.7, red, 0xff1a14], [5.5, -9, 2.7, white, 0xcfdcff],
  ]) {
    const tube = new THREE.Mesh(geometry, material);
    tube.scale.y = height;
    tube.position.set(x + height * 0.105, height / 2, z);
    tube.rotation.z = -0.21;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: halo, color: tint, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, rotation: -0.21,
    }));
    glow.position.copy(tube.position);
    glow.scale.set(2.2, height * 1.9, 1);
    group.add(tube, glow);
  }
  return group;
}

export class Showroom {
  constructor(renderer, pmrem, city = loadCity()) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05060d);
    this.scene.fog = new THREE.FogExp2(0x0b0c1c, 0.021);
    this.camera = new THREE.PerspectiveCamera(25, 1, 0.5, 200);
    this.camera.layers.enable(DIRECT_ONLY);
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.clock = 0;
    this.power = 1; // brightness of all lamps
    this.blackout = 0;
    this.selected = 0;
    this.pending = null;
    this.late = new Map(); // cars whose file arrived after the menu opened, waiting for the dark
    this.view = 'home';
    this.stand = STANDS.middle;
    this.shot = null;
    this.pointer = { x: 0, y: 0 };
    this.sway = { x: 0, y: 0 };
    this.mood = null; // cheer | launch
    this.moodTime = 0;
    this.nextWave = 7;

    this.#build(city.skyline);
    // Resolves when everything is in place. She and the cars can still arrive later.
    this.ready = city.ready.then(() => {
      this.scene.environment = createReflections(pmrem, city.around.image ? city.around : null);
      city.around.dispose();
    });
  }

  #build(picture) {
    const { scene } = this;
    this.floor = createFloor(this.camera);
    scene.add(this.floor);

    const skyline = new THREE.Mesh(
      new THREE.CylinderGeometry(70, 70, 28, 48, 1, true, Math.PI - 0.75, 1.5),
      new THREE.MeshBasicMaterial({ map: picture, side: THREE.BackSide, fog: false, color: 0xe6e6f2 })
    );
    skyline.material.map.wrapS = THREE.RepeatWrapping;
    skyline.material.map.repeat.x = -1; // seen from the inside
    skyline.position.set(0, 13.4, 8);
    scene.add(skyline);

    scene.add(createTubes());

    // Warm main light from the front, cool edge light from behind, both throwing shadows on the road
    const spot = (color, power, from, to, angle, shadow) => {
      const light = new THREE.SpotLight(color, power, 0, angle, 0.7, 2);
      light.position.set(...from);
      light.target.position.set(...to);
      if (shadow) {
        light.castShadow = true;
        light.shadow.mapSize.setScalar(LITE ? 512 : 1024);
        light.shadow.camera.near = 2;
        light.shadow.camera.far = 24;
        light.shadow.bias = -0.0006;
        light.shadow.normalBias = 0.045;
        light.shadow.radius = 1.5; // wider ones turn into dots on skin
      }
      light.userData.power = power;
      scene.add(light, light.target);
      return light;
    };
    this.lights = [
      spot(0xffdcb4, 330, [-4.2, 6.2, 8.2], [0.4, 0.6, 0], 0.6, true),
      spot(0x7fa6ff, 420, [5.5, 6, -7], [0, 0.8, 0.6], 0.5, true),
      spot(0xff4a3a, 170, [-6.5, 3.4, -5], [-0.6, 0.8, 0.4], 0.6, false),
    ];
    this.ambient = new THREE.HemisphereLight(0x8c9bd0, 0x1a1420, 0.55);
    this.ambient.userData.power = 0.55;
    scene.add(this.ambient);

    // Lamps
    const streak = createStreakTexture();
    const sprite = (map, color) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    this.flares = PLACES.flatMap(() => [-1, 1].map((side) => {
      const glow = sprite(getGlowTexture(), 0xdce8ff);
      const line = sprite(streak, 0x9fc0ff);
      glow.renderOrder = line.renderOrder = 6;
      scene.add(glow, line);
      return { side, glow, line, at: new THREE.Vector3(), front: new THREE.Vector3() };
    }));

    // Hardly any light gets under a car this low
    this.carShade = new THREE.Mesh(
      new THREE.PlaneGeometry(2.9, 5.6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: createShadeTexture(), color: 0x000000, transparent: true, depthWrite: false, fog: false })
    );
    this.carShade.position.y = 0.015;
    this.carShade.renderOrder = 1;
    this.cars = CAR_SPECS.map((spec, i) => {
      const car = this.#createCar(spec);
      scene.add(car.root);
      if (!car.isFerrari) loadCarModel(spec.id).then((model) => model && this.#bringIn(i));
      return car;
    });
    this.#park();

    this.actor = new THREE.Group();
    this.actor.scale.setScalar(PERSON);
    scene.add(this.actor);
    const shade = this.shade = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: getGlowTexture(), color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false })
    );
    shade.renderOrder = 1;
    scene.add(shade);
    this.#placeStarter();

    this.flag = createFlag({ length: 1.12, below: 0.14, width: 0.86, height: 0.62 });
    this.flag.group.visible = false;
    scene.add(this.flag.group);
    this.pole = POLE.carried.clone();
    this.hand = new THREE.Vector3();
    this.poleDirection = new THREE.Vector3();
    this.wind = new THREE.Vector3();
    this.starterReady = spawnStarter(this.actor).then((rig) => {
      this.rig = rig;
      this.flag.group.visible = !!rig;
    });
  }

  #createCar(spec) {
    const car = createCarMesh(spec.color, spec.stripe, { carId: spec.id, sunShadow: true });
    car.root.add(this.carShade.clone());
    car.root.traverse((part) => {
      if (part.isMesh && HIDDEN_PARTS.test(part.material.name)) part.layers.set(DIRECT_ONLY);
    });
    return car;
  }

  // On a slow connection a car can arrive when the menu is open already. It rolls in with the lights off.
  async #bringIn(index) {
    const car = this.#createCar(CAR_SPECS[index]);
    await this.renderer.compileAsync(car.root, this.camera, this.scene);
    this.late.set(index, car);
    this.blackout = BLACKOUT;
  }

  // The selected car gets the best place, the others stand beside and behind her
  #park() {
    const order = [this.selected, ...CAR_SPECS.keys()].filter((car, i, all) => all.indexOf(car) === i);
    order.forEach((car, place) => {
      const { root, isFerrari } = this.cars[car];
      const { x, z, yaw } = PLACES[place];
      root.position.set(x, 0, z);
      root.rotation.y = yaw;
      // Until its file is here a car is a simple model, which only shows if it is the selected one
      root.visible = !!isFerrari || place === 0;
      const [side, height, front] = LAMPS[CAR_SPECS[car].id];
      for (const flare of this.flares.slice(place * 2, place * 2 + 2)) {
        flare.glow.visible = flare.line.visible = root.visible;
        flare.at.set(flare.side * side, height, front).applyAxisAngle(UP, yaw).add(root.position);
        flare.front.set(Math.sin(yaw), 0, Math.cos(yaw));
      }
    });
  }

  #standFor(view) {
    if (view !== 'garage') return STANDS.middle;
    return this.width < this.height ? STANDS.behind : STANDS.beside;
  }

  #placeStarter() {
    this.stand = this.#standFor(this.view);
    const { x, z, yaw } = this.stand;
    this.actor.position.set(x, 0, z);
    this.actor.rotation.y = yaw;
    this.shade.position.set(x, 0.012, z);
    this.rig?.cut();
  }

  // The lights go out for a moment, and the chosen car stands in front
  select(car, instantly = false) {
    if (instantly) {
      this.pending = null;
      this.selected = car;
      this.#park();
    } else if (car !== (this.pending ?? this.selected)) {
      this.pending = car;
      this.blackout = BLACKOUT;
    }
  }

  // home | garage | setup
  show(view) {
    this.view = SHOTS[view] ? view : 'home';
    if (this.#standFor(this.view) !== this.stand) this.blackout = BLACKOUT; // she changes places in the dark
  }

  // Cut straight to the current view
  cut() {
    this.shot = null;
    this.blackout = 0;
    this.floor.userData.fresh = false;
    this.#changePlaces();
  }

  // Everything that must not be seen: a car joins, another one moves to the front, she walks over
  #changePlaces() {
    for (const [index, car] of this.late) {
      this.scene.remove(this.cars[index].root);
      this.scene.add(car.root);
      this.cars[index] = car;
    }
    this.late.clear();
    this.selected = this.pending ?? this.selected;
    this.pending = null;
    this.#park();
    this.#placeStarter();
  }

  // cheer: waves the flag for a while, launch: both arms up for the start of a race
  act(mood) {
    this.mood = mood;
    this.moodTime = 0;
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.cut();
  }

  #moveCamera(dt) {
    const { camera } = this;
    const aspect = this.width / this.height;
    const tall = aspect < 1;
    const goal = SHOTS[this.view][tall ? 'tall' : 'wide'];
    const now = (this.shot ??= { eye: [...goal.eye], look: [...goal.look], fov: goal.fov, shift: [...goal.shift] });
    const ease = (list, target) => list.forEach((value, i) => { list[i] = damp(value, target[i], 3.4, dt); });
    ease(now.eye, goal.eye);
    ease(now.look, goal.look);
    ease(now.shift, goal.shift);
    now.fov = damp(now.fov, goal.fov, 3.4, dt);

    // A slow drift, and a little to the side the mouse points at
    this.sway.x = damp(this.sway.x, this.pointer.x, 3, dt);
    this.sway.y = damp(this.sway.y, this.pointer.y, 3, dt);
    const drift = this.still ? 0 : 1;
    camera.position.set(
      now.eye[0] + (Math.sin(this.clock * 0.23) * 0.16 + this.sway.x * 0.3) * drift,
      Math.max(0.35, now.eye[1] + (Math.sin(this.clock * 0.31) * 0.04 - this.sway.y * 0.12) * drift),
      now.eye[2]
    );
    camera.lookAt(_look.fromArray(now.look));

    // Narrow windows: step back until the picture is wide enough
    const needed = tall ? 0.46 : 1.72;
    const zoom = Math.max(1, needed / aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(now.fov / 2)) * zoom));
    camera.aspect = aspect;
    camera.setViewOffset(this.width, this.height, -now.shift[0] * this.width, now.shift[1] * this.height, this.width, this.height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  #animateStarter(dt) {
    const { rig } = this;
    if (!rig) return;
    this.moodTime += dt;
    let signal = null;
    let fingers = 'hip';
    let carry = 1;
    let aim = POLE.carried;
    let options = { fade: 0.5 };
    if (this.mood === 'launch') {
      signal = 'go';
      options = { fade: 0.2 };
      aim = POLE.raised;
      carry = 0;
      fingers = 'open';
    } else if (this.mood === 'cheer') {
      signal = 'cheer';
      options = { fade: 0.4, rate: 0.7 };
      aim = _v.set(-0.12 + 0.62 * Math.sin(this.clock * 4.6), 0.9, 0.15).normalize();
      carry = 0;
      fingers = 'open';
      if (this.moodTime > 6) this.mood = null;
    } else if (this.clock > this.nextWave) {
      signal = 'wave';
      options = { fade: 0.5, rate: 0.75 };
      fingers = 'open';
      if (this.clock > this.nextWave + 2.6) this.nextWave = this.clock + 14 + Math.random() * 8;
    }
    rig.move('stand', { fade: 0.4 });
    rig.signal(signal, options);
    rig.fingers(fingers);
    this.pole.copy(aim);

    // A breeze from her right side
    const gust = 1 + 0.3 * Math.sin(this.clock * 0.8) + 0.18 * Math.sin(this.clock * 2.1);
    this.wind.set(-2.6 * gust, 0.15, -0.7 * gust);
    // She looks at the camera
    _v.copy(this.camera.position).sub(this.actor.position);
    const yaw = Math.atan2(_v.x, _v.z) - this.stand.yaw + this.sway.x * 0.12;
    const pitch = Math.atan2(1.69 * PERSON - _v.y, Math.hypot(_v.x, _v.z)); // from her eyes
    rig.update(dt, {
      yaw, pitch, attention: 0.9, carry, pole: this.pole, spin: 0,
      wind: _look.copy(this.wind).applyAxisAngle(UP, -this.stand.yaw),
    });
    this.actor.updateWorldMatrix(true, false);
    rig.gripPole(this.hand, this.poleDirection);
    this.flag.update(dt, this.hand, this.poleDirection, this.wind, 0);
  }

  #light(dt) {
    if (this.blackout > 0) {
      this.blackout -= dt;
      this.power = damp(this.power, 0, 30, dt);
      if (this.blackout <= 0) this.#changePlaces();
    } else {
      this.power = damp(this.power, 1, 5, dt);
    }
    const { power } = this;
    for (const light of this.lights) light.intensity = light.userData.power * power;
    this.ambient.intensity = this.ambient.userData.power * (0.3 + 0.7 * power);
    this.scene.environmentIntensity = 0.12 + 0.88 * power;

    // Lamps are brightest when they point straight at the camera
    for (const flare of this.flares) {
      _v.copy(this.camera.position).sub(flare.at);
      const facing = Math.max(0, _v.normalize().dot(flare.front));
      const strength = facing ** 3 * smoothstep(power, 0.25, 1);
      flare.glow.position.copy(flare.at).addScaledVector(_v, 0.12);
      flare.line.position.copy(flare.glow.position);
      flare.glow.scale.setScalar(lerp(0.5, 1.9, strength));
      flare.line.scale.set(5.5 * strength + 0.01, 0.34 * strength + 0.01, 1);
      flare.glow.material.opacity = 0.25 + 0.75 * strength;
      flare.line.material.opacity = 0.55 * strength;
    }
  }

  update(dt) {
    dt = Math.min(0.05, dt);
    this.clock += dt;
    this.#moveCamera(dt);
    this.#light(dt);
    this.#animateStarter(dt);
  }

  render() {
    const { renderer } = this;
    const before = renderer.toneMappingExposure;
    renderer.toneMappingExposure = EXPOSURE;
    renderer.shadowMap.needsUpdate = true;
    renderer.render(this.scene, this.camera);
    renderer.toneMappingExposure = before;
  }
}
