import * as THREE from 'three';
import { MIRRORED } from './wetroad.js';

// The lamps of all vehicles. Glowing glass is only a part of it: a camera sees a glare around every bright
// lamp that points at it, and the lamps shine on the road.

// Where the lamps are, measured on the models: [to the side, height, to the front] in meters from the middle
// of the car. `half`: from the middle of the lamp to its end, `size`: how high it is.
export const LAMPS = {
  viper: {
    head: { at: [0.717, 0.645, 1.975], half: 0.03, size: 0.035 },
    day: { at: [0.812, 0.752, 1.735], half: 0.02, size: 0.05 },
    tail: { at: [0.8185, 0.9275, -2.175], half: 0.02, size: 0.085 },
    third: { at: [0, 1.006, -2.265], half: 0.2, size: 0.01 },
  },
  apex911: {
    head: { at: [0.733, 0.748, 1.765], half: 0.02, size: 0.036 },
    day: { at: [0.672, 0.482, 2.1], half: 0.1, size: 0.016 },
    tail: { at: [0.655, 0.738, -2.13], half: 0.17, size: 0.04 },
    third: { at: [0, 0.79, -2.215], half: 0.4, size: 0.008 },
  },
  valkyrie: {
    head: { at: [0.683, 0.703, 2.105], half: 0.16, size: 0.02 },
    day: null,
    tail: { at: [0.508, 1.036, -1.955], half: 0.16, size: 0.018 },
    third: null,
  },
  // The model that stands in until the file is here
  simple: {
    head: { at: [0.68, 0.62, 2.36], half: 0.2, size: 0.04 },
    day: null,
    tail: { at: [0.62, 0.72, -2.37], half: 0.24, size: 0.04 },
    third: null,
  },
};

// Light of one lamp in the direction (across, up), both as tangents seen from the lamp: a wide carpet right in
// front, a hot spot far ahead, and a sharp upper edge that is a little higher on the outer side of the road
const BEAM = `
  float lampBeam(float across, float up) {
    float edge = 0.004 + 0.03 * smoothstep(0.02, 0.3, across);
    float below = 1.0 - smoothstep(edge - 0.012, edge + 0.013, up);
    float a = across * across;
    float hot = exp(-a / 0.05 - (up + 0.044) * (up + 0.044) / 0.0024);
    float wide = exp(-a / (0.36 + 1.2 * up * up) + min(0.0, up + 0.05) * 5.5);
    return below * (hot + 0.55 * wide) + 0.03 * exp(-a / 0.12 - up * up / 0.03);
  }`;

// Every spotlight with a limited reach is the pair of headlights of a car. Without a limit it stays a common
// spotlight.
const chunk = THREE.ShaderChunk;
const START = /void getSpotLightInfo\([^)]*\)\s*\{/;
if (START.test(chunk.lights_pars_begin)) {
  chunk.lights_pars_begin = chunk.lights_pars_begin
    .replace(START, (start) => `${start}
      if (spotLight.distance > 0.0) {
        vec3 from = geometryPosition - spotLight.position;
        vec3 ahead = -spotLight.direction;
        vec3 skyward = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        skyward = normalize(skyward - ahead * dot(skyward, ahead));
        float z = dot(from, ahead);
        float x = dot(from, cross(ahead, skyward));
        float up = dot(from, skyward) / max(z, 0.4);
        float shine = z > 0.0 ? lampBeam((x - 0.7) / max(z, 0.4), up) + lampBeam((x + 0.7) / max(z, 0.4), up) : 0.0;
        shine *= (1.0 - smoothstep(spotLight.distance * 0.6, spotLight.distance, z)) * smoothstep(0.45, 2.2, z) / (1.0 + z * z * 0.0012);
        // The road lies nearly along the light, so it would stay dark next to everything that stands on it.
        // Lifting the light evens that out.
        light.direction = normalize(normalize(-from) + skyward * 0.8);
        light.color = spotLight.color * shine;
        light.visible = shine > 0.0005;
        return;
      }`)
    .replace('struct SpotLight {', `${BEAM}\n  struct SpotLight {`);
} else {
  console.warn('Headlights: this version of three.js computes spotlights in another way');
}

// The headlights of the player's car: the only ones that light up everything around them
export function createHeadlights(carId) {
  const { at } = (LAMPS[carId] ?? LAMPS.simple).head;
  const light = new THREE.SpotLight(0xf1f4ff, 14, 110, Math.PI / 3, 0.2, 1);
  light.position.set(0, at[1], at[2]);
  light.target.position.set(0, at[1], at[2] + 30);
  return light;
}

const RED = new THREE.Color(1, 0.012, 0.02);
const ORANGE = new THREE.Color(1, 0.36, 0.03);
const _place = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _color = new THREE.Color();
const _side = new THREE.Matrix4();

// ---- Glass ----

// How strong the lamps of one car shine right now. Its materials read the same numbers.
export function createLampState() {
  return { night: { value: 0 }, brake: { value: 0 } };
}

// Clear glass: black and nearly invisible, but it mirrors the surroundings at full strength
export function createCover() {
  return new THREE.MeshPhysicalMaterial({
    color: 0x000000, metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.1,
    opacity: 0.1, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

// The place of a point on the car, in meters, for patterns in the glass
const withPlace = (shader, fit) => {
  shader.uniforms.fit = { value: new THREE.Vector4(fit.position.x, fit.position.y, fit.position.z, fit.scale) };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform vec4 fit;\nvarying vec3 vPlace;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position * fit.w + fit.xyz;');
};

const LENS = {
  // One round lamp on each side: a ring of light, and a field of LEDs in the middle for the brakes
  viper: `
    vec2 q = vec2(abs(vPlace.x) - 0.8185, vPlace.y - 0.9275) / 0.0885;
    float r = length(q);
    float a = atan(q.y, q.x);
    float ring = smoothstep(0.6, 0.68, r) * (1.0 - smoothstep(0.86, 0.93, r)) * (0.82 + 0.18 * cos(a * 34.0));
    float row = floor(r * 7.0);
    vec2 cell = vec2(fract(r * 7.0) - 0.5, (fract(a / 6.2832 * max(1.0, row * 6.0)) - 0.5) * (row > 0.5 ? 0.9 : 0.0));
    float dots = (1.0 - smoothstep(0.16, 0.42, length(cell))) * step(r, 0.57);
    float third = step(abs(vPlace.x), 0.25) * step(0.95, vPlace.y);
    float onDisc = step(vPlace.z, -1.9) * step(0.8, vPlace.y) * (1.0 - third);
    glowing = onDisc * ((0.12 + 0.83 * night) * ring + (0.05 + 0.02 * night) * dots + 0.03 * night + brake * (2.6 * ring + 2.4 * dots + 0.25)) + third * brake * 2.6;`,
  // Slim bars, brightest along the middle
  valkyrie: `
    float v = (vPlace.y - 1.036) / 0.02;
    float along = (abs(vPlace.x) - 0.508) / 0.175;
    float seams = smoothstep(0.02, 0.09, abs(fract(abs(vPlace.x) * 42.0) - 0.5));
    glowing = (0.25 + 0.75 * exp(-v * v * 2.2)) * (0.55 + 0.45 * seams) * (1.0 - smoothstep(0.7, 1.08, abs(along))) * (0.2 + night * 0.9 + brake * 3.6);`,
  simple: `
    float v = (vPlace.y - 0.72) / 0.04;
    glowing = (0.3 + 0.7 * exp(-v * v * 2.0)) * (night * 1.0 + brake * 3.0);`,
};

// Red plastic that shines from the inside
export function createTailLens(carId, state, fit) {
  const material = new THREE.MeshPhysicalMaterial({ color: 0x8e0a0e, metalness: 0, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = state.night;
    shader.uniforms.brake = state.brake;
    withPlace(shader, fit);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float night, brake;\nvarying vec3 vPlace;')
      .replace('#include <emissivemap_fragment>', `
        float glowing = 0.0;
        ${LENS[carId]}
        totalEmissiveRadiance = vec3(${RED.toArray().map((c) => c.toFixed(3)).join()}) * glowing;`);
  };
  material.customProgramCacheKey = () => `tail-${carId}`;
  return material;
}

// The lamps of the 911 are photographs with a second picture of the parts that shine. The bright band in the
// middle belongs to the brakes.
export function createPhotoLens(source, state) {
  const material = source.clone();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = state.night;
    shader.uniforms.brake = state.brake;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float night, brake;')
      .replace('#include <emissivemap_fragment>', `
        vec3 shining = texture2D(emissiveMap, vEmissiveMapUv).rgb;
        float isLamp = step(0.78, vMapUv.y);
        float band = isLamp * smoothstep(0.07, 0.3, min(diffuseColor.g, diffuseColor.b));
        float red = isLamp * smoothstep(0.05, 0.3, diffuseColor.r);
        totalEmissiveRadiance = vec3(${RED.toArray().map((c) => c.toFixed(3)).join()}) * (shining.r * (night * 1.1 + brake * 1.0) + (band * 2.2 + red * 0.16) * brake + red * 0.02 * night);`);
  };
  material.customProgramCacheKey = () => 'tail-photo';
  return material;
}

// Headlights and the small daytime lamps. `day`, `dark`: how strong they shine by day and at night
export function createBulb(state, day, dark, color = 0xeaf2ff) {
  const material = new THREE.MeshBasicMaterial({ color });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.night = state.night;
    shader.uniforms.power = { value: new THREE.Vector2(day, dark) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float night;\nuniform vec2 power;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(power.x, power.y, night);');
  };
  material.customProgramCacheKey = () => 'bulb';
  return material;
}

// ---- Glare ----

const GLARE = {
  vertexShader: `
    attribute vec4 at;     // place, and how far the glare reaches
    attribute vec4 along;  // from the middle of the lamp to its end, and how much of a star it has
    attribute vec4 aim;    // where the lamp points, and how narrow its light is
    attribute vec3 light;
    varying vec2 vAt, vAlong;
    varying vec3 vLight;
    varying float vStar, vCore;
    void main() {
      vec3 toEye = cameraPosition - at.xyz;
      float far = length(toEye);
      float facing = dot(toEye / far, aim.xyz);
      // Off to the side of a headlight there is little to see, a tail light shines nearly everywhere
      float seen = mix(smoothstep(-0.02, 0.45, facing), smoothstep(-0.05, 0.2, facing) * (0.16 + 0.84 * pow(max(facing, 0.0), 9.0)), aim.w);
      float reach = at.w * (0.55 + 0.45 * seen) + far * 0.0042; // a small light in the distance never gets lost
      vec4 here = viewMatrix * vec4(at.xyz, 1.0);
      here.xyz *= 1.0 - min(0.3, 0.35 / far); // in front of the bodywork around the lamp
      vec2 end = (viewMatrix * vec4(along.xyz, 0.0)).xy;
      vec2 corner = position.xy * (reach + abs(end));
      here.xy += corner;
      vAt = corner / reach;
      vAlong = end / reach;
      vLight = light * seen / (1.0 + far * far * 0.00012);
      vStar = along.w * seen;
      vCore = mix(0.12, 1.0, max(smoothstep(6.0, 45.0, far), aim.w * 0.35)); // up close the lamp itself is bright enough
      gl_Position = seen > 0.003 ? projectionMatrix * here : vec4(0.0, 0.0, 2.0, 1.0);
    }`,
  fragmentShader: `
    varying vec2 vAt, vAlong;
    varying vec3 vLight;
    varying float vStar, vCore;
    void main() {
      float t = clamp(dot(vAt, vAlong) / max(dot(vAlong, vAlong), 1e-6), -1.0, 1.0);
      vec2 from = vAt - vAlong * t;
      float d = length(from); // 0 on the lamp, 1 where the glare ends
      float fade = max(0.0, 1.0 - d);
      fade *= fade;
      float glare = fade * (vCore * 0.011 / (d * d + 0.012) + (0.025 + 0.175 * vCore) * fade);
      // Thin rays, as from the blades inside a lens
      float a = atan(from.y, from.x);
      float rays = pow(abs(cos(a * 3.0 + 0.4)), 60.0) + 0.6 * pow(abs(cos(a * 4.0 + 1.1)), 90.0);
      glare += vStar * rays * fade * fade * 0.16 / (d + 0.12);
      gl_FragColor = vec4(vLight * glare, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

class Batch {
  constructor(scene, geometry, attributes, max, material, order) {
    this.max = max;
    this.count = 0;
    this.arrays = {};
    const instanced = new THREE.InstancedBufferGeometry().copy(geometry);
    for (const [name, size] of Object.entries(attributes)) {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage);
      instanced.setAttribute(name, attribute);
      this.arrays[name] = attribute;
    }
    this.mesh = new THREE.Mesh(instanced, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...material }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  begin() {
    this.count = 0;
  }

  end() {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.instanceCount = this.count;
    for (const attribute of Object.values(this.arrays)) attribute.needsUpdate = true;
  }
}

// ---- Light on the road ----

// Tarmac looks nearly black in the glow of the city, but not in the light of a lamp. Its smooth stones would
// also throw too much of that light straight at a camera ahead.
export function takesHeadlights(material, much) {
  const { onBeforeCompile } = material;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float tar = 1.0 - smoothstep(0.03, 0.3, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
      reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, dot(reflectedLight.directDiffuse, vec3(0.3, 0.5, 0.2)) * vec3(1.02, 1.0, 0.96) * ${much.toFixed(1)}, tar);
      reflectedLight.directSpecular *= 0.1;`);
  };
  material.customProgramCacheKey = () => `${key}|headlights-${much}`;
  return material;
}

// What lies under the light gets brighter by a factor, like a real surface: white paint shines, tar stays dark
const BRIGHTEN = { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor };

const PLACE_ON_ROAD = `
  attribute vec4 spot;   // place of the vehicle, direction it points
  attribute vec4 lamps;  // slope of the road, distance between the lamps, their height, how strong
  uniform vec4 field;    // x, z of the near edge, width, length
  varying vec2 vRoad;
  varying vec4 vLamps;
  void main() {
    vRoad = vec2(position.x * field.z, field.y + position.y * field.w);
    vLamps = lamps;
    float s = sin(spot.w), c = cos(spot.w);
    vec3 here = vec3(spot.x + s * vRoad.y - c * vRoad.x, spot.y + 0.1 + lamps.x * vRoad.y, spot.z + c * vRoad.y + s * vRoad.x);
    vec4 view = viewMatrix * vec4(here, 1.0);
    view.xyz *= 1.0 - 0.12 / max(2.0, length(view.xyz)); // never below the road, however it bends
    gl_Position = projectionMatrix * view;
  }`;

export class LampLight {
  constructor(scene, vehicles = 24) {
    const quad = new THREE.PlaneGeometry(2, 2);
    this.glare = new Batch(scene, quad, { at: 4, along: 4, aim: 4, light: 3 }, vehicles * 7, { ...GLARE, blending: THREE.AdditiveBlending }, 6);
    this.glare.mesh.layers.enable(MIRRORED);
    const ground = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    // Everybody else's headlights. The player's car has real ones.
    this.pools = new Batch(scene, ground, { spot: 4, lamps: 4 }, vehicles, {
      ...BRIGHTEN,
      side: THREE.DoubleSide,
      uniforms: { field: { value: new THREE.Vector4(0, 2.6, 20, 46) } },
      vertexShader: PLACE_ON_ROAD,
      fragmentShader: `
        varying vec2 vRoad;
        varying vec4 vLamps;
        ${BEAM}
        void main() {
          float z = vRoad.y - 1.9;
          float up = -vLamps.z / z;
          float shine = lampBeam((vRoad.x - vLamps.y) / z, up) + lampBeam((vRoad.x + vLamps.y) / z, up);
          shine *= (1.0 - smoothstep(12.0, 46.0, z)) * smoothstep(0.45, 2.2, z) * (1.0 - smoothstep(7.0, 10.0, abs(vRoad.x)));
          gl_FragColor = vec4(vec3(0.92, 0.97, 1.0) * vLamps.w * shine / (0.6 + shine), 1.0);
        }`,
    }, 3);
    // Red light of the tail lamps behind the car
    this.embers = new Batch(scene, ground, { spot: 4, lamps: 4 }, vehicles, {
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { field: { value: new THREE.Vector4(0, -7.4, 6, 6) } },
      vertexShader: PLACE_ON_ROAD,
      fragmentShader: `
        varying vec2 vRoad;
        varying vec4 vLamps;
        float lamp(float x, float z) {
          float far = x * x + z * z + vLamps.z * vLamps.z;
          return z > 0.0 ? vLamps.z * z / (far * far) : 0.0; // the lamps point backward, not down
        }
        void main() {
          float z = -2.0 - vRoad.y;
          float shine = lamp(vRoad.x - vLamps.y, z) + lamp(vRoad.x + vLamps.y, z);
          shine *= (1.0 - smoothstep(2.0, 5.4, z)) * (1.0 - smoothstep(1.6, 3.0, abs(vRoad.x))) * vLamps.w;
          gl_FragColor = vec4(shine, shine * 0.05, shine * 0.035, 1.0);
        }`,
    }, 3);
    this.pools.start = 1.9; // where the lamps are in the shaders above
    this.embers.start = -2;
    this.weather = 1; // the glare is wider in the rain
    this.lit = [];
  }

  #lamp(vehicle, lamp, side, front, color, power, reach, star) {
    const { glare } = this;
    if (glare.count >= glare.max || !lamp) return;
    const { matrixWorld } = vehicle.mesh.body;
    const i = glare.count++;
    const { at, along, aim, light } = glare.arrays;
    _place.set(lamp.at[0] * side, lamp.at[1], lamp.at[2]).applyMatrix4(matrixWorld);
    _axis.set(lamp.half, 0, 0).transformDirection(matrixWorld).multiplyScalar(lamp.half);
    _aim.set(0, 0, front ? 1 : -1).transformDirection(matrixWorld);
    at.setXYZW(i, _place.x, _place.y, _place.z, reach * this.weather);
    along.setXYZW(i, _axis.x, _axis.y, _axis.z, star);
    aim.setXYZW(i, _aim.x, _aim.y, _aim.z, front ? 1 : 0);
    light.setXYZ(i, color.r * power, color.g * power, color.b * power);
  }

  #onRoad(batch, vehicle, lamp, power) {
    if (batch.count >= batch.max) return;
    const { pos, yaw, mesh } = vehicle;
    const i = batch.count++;
    const slope = -Math.sin(mesh.root.rotation.x);
    const ahead = lamp.at[2] - batch.start; // longer and shorter vehicles
    batch.arrays.spot.setXYZW(i, pos.x + Math.sin(yaw) * ahead, pos.y + slope * ahead, pos.z + Math.cos(yaw) * ahead, yaw);
    batch.arrays.lamps.setXYZW(i, slope, lamp.at[0], lamp.at[1], power);
  }

  // Follows the vehicles to where they are now. `night`: 0..1, how bright the headlights are
  update({ night, racers, traffic, camera, dt }) {
    const { glare, pools, embers } = this;
    for (const batch of [glare, pools, embers]) batch.begin();
    this.lit.length = 0;
    if (night) for (const list of [racers, traffic]) for (const v of list) if (v.mesh.root.visible) this.lit.push(v);
    for (const vehicle of racers) this.#shine(vehicle, night, camera, dt, true);
    for (const vehicle of traffic) this.#shine(vehicle, night, camera, dt, false);
    for (const batch of [glare, pools, embers]) batch.end();
  }

  // Every light on the road multiplies what is there already. Where many shine on the same place, they
  // would burn it out, so each of them gives less. Returns 1 for a vehicle on its own.
  #share(vehicle) {
    const { pos, yaw } = vehicle;
    const x = pos.x + Math.sin(yaw) * 13;
    const z = pos.z + Math.cos(yaw) * 13;
    let others = 0;
    for (const v of this.lit) {
      if (v === vehicle) continue;
      const sin = Math.sin(v.yaw);
      const cos = Math.cos(v.yaw);
      const ahead = (x - v.pos.x) * sin + (z - v.pos.z) * cos;
      const aside = (x - v.pos.x) * cos - (z - v.pos.z) * sin;
      const beyond = Math.max(0, 8 - ahead, ahead - (v.isPlayer ? 50 : 20)); // outside of the light of v
      others += (v.isPlayer ? 1.6 : 1) * Math.exp(-(beyond * beyond + aside * aside) / 70);
    }
    return 1 / (1 + others * 1.2);
  }

  #shine(vehicle, night, camera, dt, racing) {
    const { lamps, lampState, body, root } = vehicle.mesh;
    if (!lamps || !root.visible) return;
    const { brake } = lampState;
    lampState.night.value = night;
    // LEDs are quick, but not instant
    brake.value = THREE.MathUtils.damp(brake.value, vehicle.braking || vehicle.wrecked ? 1 : 0, 26, dt);
    body.updateWorldMatrix(true, false);
    const away = _place.setFromMatrixPosition(body.matrixWorld).distanceTo(camera.position);
    if (away < 1.2) return; // the camera is inside
    _color.setRGB(0.86, 0.93, 1);
    for (const side of [-1, 1]) {
      if (night > 0) this.#lamp(vehicle, lamps.head, side, true, _color, 1.7 * night, 0.5, 0.7);
      else if (racing) this.#lamp(vehicle, lamps.day ?? lamps.head, side, true, _color, 1.1, 0.3, 0.12);
      const red = 0.9 * night + brake.value * (night ? 1.6 : 1.3);
      if (red > 0.02) this.#lamp(vehicle, lamps.tail, side, false, RED, red, (night ? 0.3 : 0.2) + brake.value * 0.18, 0);
    }
    if (lampState.hazard?.value) {
      for (const side of [-1, 1]) for (const front of [true, false]) this.#lamp(vehicle, front ? lamps.head : lamps.tail, side, front, ORANGE, 0.9, 0.3, 0);
    }
    if (lamps.third && brake.value > 0.02) this.#lamp(vehicle, lamps.third, 1, false, RED, brake.value * 0.8, 0.14, 0);
    if (!night || away > 120) return;
    if (!vehicle.isPlayer) this.#onRoad(this.pools, vehicle, lamps.head, 0.36 * night * this.#share(vehicle) * (1 - THREE.MathUtils.smoothstep(away, 20, 120)));
    this.#onRoad(this.embers, vehicle, lamps.tail, 0.035 * night + brake.value * 0.3);
  }

  dispose() {
    for (const { mesh } of [this.glare, this.pools, this.embers]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

// Where the two tail lamps of a car are right now
export function tailPlaces(mesh, out) {
  const { at } = mesh.lamps.tail;
  mesh.body.updateWorldMatrix(true, false);
  _side.copy(mesh.body.matrixWorld);
  out[0].set(-at[0], at[1], at[2]).applyMatrix4(_side);
  out[1].set(at[0], at[1], at[2]).applyMatrix4(_side);
  return out;
}
