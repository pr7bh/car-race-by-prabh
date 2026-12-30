import * as THREE from 'three';
import { getTrafficModels } from './assets.js';
import { createLampState } from './lamps.js';
import { LITE } from './scenery.js';
import { createContactShadowTexture } from './textures.js';
import { ROAD_HEIGHT } from './wheels.js';
import { MIRRORED } from './wetroad.js';

// The everyday cars on the road. All models share one picture and one material: every corner of a model knows
// how rough it is, whether it is painted, and whether it belongs to a lamp or to a wheel. A whole car is a
// single draw call that way, plus its windows when it is near.

// How far away the simpler models take over, in meters
const NEAR = LITE ? 24 : 42;
const MIDDLE = LITE ? 70 : 120;

const VERTEX = {
  declare: `#include <common>
  attribute vec4 color;    // its own color, and how much paint lies on it
  attribute vec4 _surface; // roughness, metalness, lamp (0.5: front, 1: rear), wheel (0.5: front, 1: rear)
  uniform vec4 hubs;       // height and place of the front axle, and of the rear axle
  uniform float rolled;
  varying vec4 vTint, vSurface;
  varying vec3 vPlace;`,
  normal: `#include <beginnormal_vertex>
  float turned = _surface.w > 0.2 ? rolled : 0.0;
  mat2 turn = mat2(cos(turned), sin(turned), -sin(turned), cos(turned));
  objectNormal.yz = turn * objectNormal.yz;`,
  position: `#include <begin_vertex>
  vec2 hub = _surface.w > 0.7 ? hubs.zw : hubs.xy;
  if (_surface.w > 0.2) transformed.yz = hub + turn * (transformed.yz - hub);
  vTint = vec4(pow(color.rgb, vec3(2.2)), color.a);
  vSurface = _surface;
  vPlace = position;`,
};

// The lamps are pictures of real ones. Their colors tell what they are for: clear glass is a headlight in
// front and a reversing light at the back, red shines at night and when braking, orange blinks.
const COLORS = `
  diffuseColor.rgb *= vTint.rgb * mix(vec3(1.0), paint, vTint.a);
  float light, clear, orange, red, middle;
  bool front = vSurface.z < 0.75;
  if (vSurface.z > 0.25) {
    vec3 lens = diffuseColor.rgb;
    light = max(lens.r, max(lens.g, lens.b));
    vec2 part = lens.gb / max(lens.r, 0.004);
    clear = smoothstep(0.45, 0.75, min(part.x, part.y));
    orange = (1.0 - clear) * smoothstep(0.12, 0.3, part.x - part.y);
    red = (1.0 - clear) * (1.0 - orange);
    vec4 at = front ? headAt : tailAt;
    vec2 off = (abs(vPlace.xy) - at.xy) / at.zw;
    middle = exp(-dot(off, off) * 1.6); // where the bulb sits
    // Some of the pictures are nearly black: add red plastic, and the reflector around the bulb
    if (front) diffuseColor.rgb += vec3(0.34, 0.35, 0.37) * clear * middle * (1.0 - min(1.0, light * 2.0));
    else diffuseColor.rgb = max(lens, vec3(0.24, 0.005, 0.008) * red * (0.6 + light * 3.0));
  }`;
const LAMPS_ON = `
  if (vSurface.z > 0.25) {
    vec3 shining = vec3(1.0, 0.36, 0.03) * orange * (light * 5.0 + 0.4) * hazard;
    float core = pow(middle, 4.0); // the bulb is far brighter than the glass around it
    if (front) shining += vec3(0.95, 0.97, 1.0) * night * (clear * (light * 0.4 + middle * 0.9 + core * 5.0) + core * 1.2);
    else shining += vec3(1.0, 0.012, 0.02) * (red * (0.25 + 2.2 * light) * (night * (0.35 + 0.5 * middle) + brake * (0.9 + 1.8 * middle)));
    totalEmissiveRadiance = shining;
  }`;

function patch(shader) {
  Object.assign(shader.uniforms, this.userData.car);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', VERTEX.declare)
    .replace('#include <beginnormal_vertex>', VERTEX.normal)
    .replace('#include <begin_vertex>', VERTEX.position);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform vec3 paint;
      uniform vec4 headAt, tailAt;
      uniform float night, brake, hazard;
      varying vec4 vTint, vSurface;
      varying vec3 vPlace;`)
    .replace('#include <color_fragment>', COLORS)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vSurface.x, 0.36, vTint.a);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vSurface.y, 0.35, vTint.a);')
    .replace('#include <emissivemap_fragment>', LAMPS_ON)
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= vTint.a;');
}

function createBodyMaterial(map) {
  const material = new THREE.MeshPhysicalMaterial({ map, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.15, side: THREE.DoubleSide });
  const lamps = createLampState();
  material.userData.car = {
    ...lamps, hazard: { value: 0 }, rolled: { value: 0 }, hubs: { value: new THREE.Vector4() },
    paint: { value: new THREE.Color() }, headAt: { value: new THREE.Vector4() }, tailAt: { value: new THREE.Vector4() },
  };
  material.onBeforeCompile = patch;
  material.customProgramCacheKey = () => 'traffic';
  return material;
}

// Tinted windows, and clear glass in front of the lamps. Black, so all one sees of it is what it reflects.
function createGlass() {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x000000, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.1,
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 color;\nvarying float vDark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDark = color.r;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vDark;')
      .replace('#include <color_fragment>', 'diffuseColor.a = mix(0.06, 0.66, vDark);');
  };
  material.customProgramCacheKey = () => 'traffic-glass';
  return material;
}

let shared = null; // what all cars have in common
let shown = false; // see oneOfEach
const spare = []; // materials of cars that are gone, for the next ones

function prepare(models) {
  const map = models.map;
  shared = {
    glass: createGlass(),
    shadow: new THREE.MeshBasicMaterial({ map: createContactShadowTexture(), transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    map,
    kinds: {},
  };
  map.anisotropy = 4;
  for (const [id, { near, glass, middle, far, hubs, radius, size, head, tail }] of Object.entries(models.kinds)) {
    const lamp = ({ at, wide, high, front }) => ({ at: [at[0], at[1], front], half: wide * 0.28, size: high / 2 });
    shared.kinds[id] = {
      near, glass, middle, far, hubs, radius,
      shadow: new THREE.PlaneGeometry(size[0] * 1.3, size[2] * 1.16).rotateX(-Math.PI / 2),
      lamps: { head: lamp(head), day: null, tail: lamp(tail), third: null },
      headAt: [head.at[0], head.at[1], Math.max(0.05, head.wide * 0.3), Math.max(0.05, head.high * 0.4)],
      tailAt: [tail.at[0], tail.at[1], Math.max(0.05, tail.wide * 0.45), Math.max(0.05, tail.high * 0.45)],
    };
  }
}

// Every model once, to be drawn while the game is loading, so that none has to be sent to the graphics card
// in the middle of a race. Null if that is done already, or if there are no models.
export function oneOfEach() {
  if (shown || !shared) return null;
  shown = true;
  const material = createBodyMaterial(shared.map);
  spare.push(material);
  const group = new THREE.Group();
  for (const { near, glass, middle, far, shadow } of Object.values(shared.kinds)) {
    group.add(new THREE.Mesh(glass, shared.glass), new THREE.Mesh(shadow, shared.shadow));
    for (const geometry of [near, middle, far]) group.add(new THREE.Mesh(geometry, material));
  }
  return group;
}

// Null as long as the models are not here
export function createTrafficCar(kindId, colorHex, castsShadow) {
  const models = getTrafficModels();
  if (!models) return null;
  if (!shared) prepare(models);
  const kind = shared.kinds[kindId];

  const material = spare.pop() ?? createBodyMaterial(shared.map);
  const { car } = material.userData;
  car.paint.value.setHex(colorHex);
  car.hubs.value.fromArray(kind.hubs);
  car.headAt.value.fromArray(kind.headAt);
  car.tailAt.value.fromArray(kind.tailAt);
  for (const name of ['night', 'brake', 'hazard', 'rolled']) car[name].value = 0;

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = ROAD_HEIGHT;
  root.add(body);
  // Soft shadow right on the asphalt, any higher and it would hide the bottom of the tires
  const shadow = new THREE.Mesh(kind.shadow, shared.shadow);
  shadow.position.y = ROAD_HEIGHT + 0.04;
  shadow.renderOrder = 1;
  root.add(shadow);

  const [near, middle, far] = ['near', 'middle', 'far'].map((detail) => new THREE.Mesh(kind[detail], material));
  const glass = new THREE.Mesh(kind.glass, shared.glass);
  near.castShadow = middle.castShadow = castsShadow;
  body.add(near, middle, far, glass);

  // `away`: distance to the camera. The road only ever mirrors the simpler models.
  const setDetail = (away) => {
    near.visible = glass.visible = away < NEAR;
    middle.visible = away < MIDDLE;
    far.visible = !middle.visible;
    middle.layers.set(MIRRORED);
    if (!near.visible) middle.layers.enable(0);
  };
  far.layers.enable(MIRRORED);
  setDetail(0);

  return {
    root, body, setDetail, colorHex,
    lamps: kind.lamps, lampState: car, wheelRadius: kind.radius,
    turn(angle) { car.rolled.value = angle; },
    dispose() { spare.push(material); }, // everything else is shared
  };
}
