import * as THREE from 'three';
import { getNoiseTexture } from './sky.js';

// Two blue jets of fire from the exhaust, and the light they throw on the road

const LENGTH = 2.5; // meters
const POOL = { width: 7, length: 12, middle: -4.4 }; // the piece of road that can be lit

// Each jet is one picture between its pipe and its tip, always turned toward the camera
const jets = new THREE.BufferGeometry();
jets.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
jets.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([-1, 1].flatMap((pipe) => [[-1, 0], [1, 0], [-1, 1], [1, 1]].flatMap(([across, along]) => [pipe, across, along]))), 3));
jets.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6]);
jets.userData.sharedAsset = true;

const JET_VERTEX = `
  uniform float power;
  uniform vec3 pipe; // to the side, up, back
  attribute vec3 corner; // which pipe, across, along
  varying vec2 vAt;
  varying float vLength;
  void main() {
    vec3 from = (modelViewMatrix * vec4(pipe.x * corner.x, pipe.yz, 1.0)).xyz;
    vec3 to = (modelViewMatrix * vec4(pipe.x * corner.x, pipe.y, pipe.z - ${LENGTH.toFixed(1)} * power, 1.0)).xyz;
    vec3 ray = normalize(from);
    vec3 along = to - from;
    along -= ray * dot(along, ray);
    vLength = max(length(along), 0.001);
    along /= vLength;
    float reach = 0.75; // room for the glow
    float end = corner.z * 2.0 - 1.0;
    vAt = vec2(corner.y * reach, corner.z * vLength + end * reach);
    gl_Position = projectionMatrix * vec4(mix(from, to, corner.z) + along * end * reach + cross(along, ray) * corner.y * reach, 1.0);
  }`;

const JET_FRAGMENT = `
  uniform float power;
  varying vec2 vAt;
  varying float vLength;
  void main() {
    float t = clamp(vAt.y / vLength, 0.0, 1.0); // from the pipe to the tip
    float away = length(vec2(vAt.x, vAt.y - t * vLength));
    float width = mix(0.085, 0.16, smoothstep(0.0, 0.22, t)) * (1.0 - 0.8 * t * t);
    float x = away * away / (width * width);
    float fire = exp(-x * 1.5) * (1.0 - 0.55 * t);
    float core = exp(-x * 7.0) * (1.0 - t) * (1.0 + 0.45 * cos(t * 30.0)); // the bright knots of a fast jet
    float glow = exp(-away * away * 11.0) * (1.0 - 0.6 * t) * smoothstep(0.75, 0.45, away);
    vec3 color = mix(vec3(0.05, 0.42, 1.6), vec3(0.32, 0.12, 1.3), t) * fire * 1.5 + vec3(1.3, 1.6, 2.0) * core + vec3(0.02, 0.16, 0.8) * glow * 0.55;
    gl_FragColor = vec4(color * min(power, 1.4), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.a = min(1.0, fire * 0.75) * min(power, 1.0); // hides the road behind it, so it stays blue in the sun
  }`;

const POOL_VERTEX = `
  uniform vec3 pipe;
  varying vec2 vAt;
  varying vec2 vGround;
  void main() {
    vAt = vec2(position.x, pipe.z - position.z - (${POOL.middle.toFixed(1)}));
    vec4 world = modelMatrix * vec4(position, 1.0);
    vGround = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const POOL_FRAGMENT = `
  uniform float power;
  uniform vec3 pipe;
  uniform sampler2D noiseMap;
  varying vec2 vAt;
  varying vec2 vGround;
  void main() {
    // A row of light close above the ground. These are colors of the screen, so that it fades out evenly.
    float behind = vAt.y - clamp(vAt.y, 0.0, ${LENGTH.toFixed(1)} * power);
    float far = max(abs(vAt.x) - pipe.x, 0.0);
    far = far * far + behind * behind;
    float light = exp(-far * 1.1) * 0.75 + exp(-far * 0.42) * 0.4;
    // Asphalt is rough, so it does not shine evenly
    float grit = texture2D(noiseMap, vGround * 1.9).r * 0.5 + texture2D(noiseMap, vGround * 7.3).r * 0.7;
    gl_FragColor = vec4(vec3(0.06, 0.34, 0.95) * light * (0.35 + grit) * min(power, 1.5), 1.0);
  }`;

let pool = null;

// `aside`, `height`, `back`: where the pipes are on the car. Returns a function that burns or goes out, called every frame.
export function createNitro(body, root, { aside, height, back }) {
  const uniforms = {
    power: { value: 0 },
    pipe: { value: new THREE.Vector3(aside, height, -back) },
    noiseMap: { value: getNoiseTexture() },
  };
  const fire = new THREE.Mesh(jets, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: JET_VERTEX,
    fragmentShader: JET_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  fire.frustumCulled = false; // its shape is made on the GPU
  fire.renderOrder = 6;

  pool ??= new THREE.PlaneGeometry(POOL.width, POOL.length).rotateX(-Math.PI / 2);
  const light = new THREE.Mesh(pool, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: POOL_VERTEX,
    fragmentShader: POOL_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  }));
  light.position.set(0, 0.04, POOL.middle);
  light.renderOrder = 1;
  body.add(fire);
  root.add(light);

  let power = 0;
  let age = 0;
  const burn = (on, dt) => {
    age = on ? age + dt : 0;
    const goal = on ? 1 + 0.9 * Math.exp(-age / 0.18) : 0; // the first burst is the longest
    power += (goal - power) * (1 - Math.exp(-dt / (on ? 0.03 : 0.08)));
    if (!on && power < 0.02) power = 0;
    uniforms.power.value = power * (0.9 + Math.random() * 0.2);
    fire.visible = light.visible = power > 0;
  };
  burn(false, 1);
  return burn;
}
