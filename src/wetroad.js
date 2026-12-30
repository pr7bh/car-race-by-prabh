import * as THREE from 'three';
import { getNoiseTexture, sceneTime } from './sky.js';

// A road in the rain. The city, the cars and their lamps are drawn upside down into a small picture first.
// The asphalt shows it: sharp in the puddles, smeared where the road is only damp.

export const MIRRORED = 2; // layer of everything that shows in the road, and of all lights

// Not in it: the insides of the cars, and what nobody could make out in a puddle. Every material costs time,
// and the glow of the lamps is a thing of its own (see lamps.js).
const UNSEEN = new RegExp([
  'leather|interior|carpet|carbon|floormat|dashboard|panel|hardware|mechanical|brake|disc|logo|license|chrome|driver',
  '^cover|^tail|^head|^day|^photo|signal|dodger|yellow|^mirror',
  '^steps|^seats|^steel|^roof|^housing|^hood',
].join('|'), 'i');

// Makes an object show in the road, but not the shadows and light cones that lie on it
export function showInRoad(root) {
  root.traverse((obj) => {
    if (obj.isLight || (obj.material && obj.geometry.type !== 'PlaneGeometry' && !UNSEEN.test(obj.material.name))) obj.layers.enable(MIRRORED);
  });
}

const _normal = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();
const _turn = new THREE.Matrix4();
const _plane = new THREE.Plane();
const _clip = new THREE.Vector4();
const _corner = new THREE.Vector4();

const HEADER = `#include <common>
  uniform sampler2D mirrorMap, puddleMap;
  uniform float mirrorTime;
  varying vec4 vMirror;
  varying vec3 vRoad;
  vec3 mirrored(vec2 at, float blur) {
    vec3 c = textureLod(mirrorMap, clamp(at, 0.002, 0.998), blur).rgb;
    c = pow(c, vec3(2.2)); // the picture is finished like the one on the screen, back to light
    return c / (1.06 - 0.8 * c);
  }
  float scatter(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // Rings around falling drops, one after the other in every cell
  vec2 rings(vec2 p) {
    vec2 cell = floor(p);
    float shift = scatter(cell);
    float age = fract(mirrorTime * 1.35 + shift);
    vec2 to = fract(p) - 0.5 - (vec2(scatter(cell + 7.3), scatter(cell + 3.1)) - 0.5) * 0.4;
    float far = length(to);
    float ring = far - age * 0.42;
    return to / max(far, 0.001) * sin(ring * 60.0) * smoothstep(0.075, 0.0, abs(ring)) * (1.0 - age) * step(far, 0.48);
  }`;

export class WetRoad {
  constructor(lite) {
    this.share = lite ? 0.3 : 0.42; // size of the picture compared with the screen
    this.target = new THREE.WebGLRenderTarget(4, 4, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    // Finished exactly like the picture on the screen, so both are drawn by the same shader programs
    this.target.isXRRenderTarget = true;
    this.target.texture.colorSpace = THREE.SRGBColorSpace;
    this.target.texture.internalFormat = 'RGBA8';
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.set(MIRRORED);
    this.matrix = new THREE.Matrix4();
    this.uniforms = {
      mirrorMap: { value: this.target.texture },
      mirrorMatrix: { value: this.matrix },
      mirrorTime: sceneTime,
      puddleMap: { value: getNoiseTexture() },
    };
    this.up = new THREE.Vector3(0, 1, 0);
    this.size = new THREE.Vector2();
    this.skip = lite; // phones draw it for every other frame only
    this.odd = false;
  }

  // Lets a material of the ground shine. `wet`: 0..1, how much of it is under water
  soak(material, wet) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 mirrorMatrix;\nvarying vec4 vMirror;\nvarying vec3 vRoad;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = (modelMatrix * vec4(position, 1.0)).xyz;\nvMirror = mirrorMatrix * vec4(vRoad, 1.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', HEADER)
        .replace('#include <opaque_fragment>', `
          float puddle = texture2D(puddleMap, vRoad.xz * 0.017).r * 0.7 + texture2D(puddleMap, vRoad.xz * 0.071 + 0.4).r * 0.3;
          puddle = smoothstep(${(0.64 - wet * 0.22).toFixed(3)}, ${(0.76 - wet * 0.22).toFixed(3)}, puddle);
          vec3 toEye = cameraPosition - vRoad;
          float distant = length(toEye);
          vec2 shake = rings(vRoad.xz * 1.7) + rings(vRoad.xz * 2.3 + 5.7);
          shake *= smoothstep(38.0, 8.0, distant) * mix(0.25, 1.0, puddle) * 0.011;
          #ifdef USE_NORMALMAP_TANGENTSPACE
            shake += mapN.xy * mix(0.02, 0.0015, puddle);
          #endif
          vec2 at = vMirror.xy / vMirror.w + shake;
          // A damp road pulls every light into a long streak toward the viewer
          float smear = mix(0.085, 0.006, puddle);
          float blur = mix(2.4, 0.0, puddle);
          float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
          vec3 image = vec3(0.0);
          for (int i = -2; i <= 2; i++) image += mirrored(at + vec2(0.0, (float(i) + grain) * 0.5 * smear), blur) * 0.2;
          float facing = clamp(toEye.y / distant, 0.0, 1.0);
          float shine = mix(0.62, 0.96, puddle) * (0.09 + 0.91 * pow(1.0 - facing, 3.2));
          outgoingLight = mix(outgoingLight * mix(0.85, 0.35, puddle), image, shine);
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => `wet-${wet}`;
    return material;
  }

  // Draws the picture for this frame. `point`, `up`: the road below the player, which the mirror lies on
  reflect(renderer, scene, camera, point, up) {
    this.odd = !this.odd;
    if (this.skip && this.odd) return;
    const { target } = this;
    renderer.getDrawingBufferSize(this.size).multiplyScalar(this.share).floor();
    if (target.width !== this.size.x || target.height !== this.size.y) target.setSize(this.size.x, this.size.y);
    this.up.lerp(up, 0.12).normalize();
    this.#place(camera, point);

    // The shadow map belongs to the picture on the screen
    const { needsUpdate } = renderer.shadowMap;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.needsUpdate = needsUpdate;
  }

  // Puts the camera below the road, looking up at the mirror
  #place(camera, point) {
    const mirror = this.camera;
    const normal = _normal.copy(this.up);
    const across = (v) => v.addScaledVector(normal, -2 * _plane.distanceToPoint(v));
    _plane.setFromNormalAndCoplanarPoint(normal, point);
    _turn.extractRotation(camera.matrixWorld);
    _eye.setFromMatrixPosition(camera.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_turn).add(_eye);
    mirror.up.set(0, 1, 0).applyMatrix4(_turn).reflect(normal);
    mirror.position.copy(across(_eye));
    mirror.lookAt(across(_look));
    mirror.near = camera.near;
    mirror.far = camera.far;
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);

    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

    // Nothing below the road may show: the near plane of the camera is tilted into it
    // (Eric Lengyel, "Oblique View Frustum Depth Projection and Clipping")
    _origin.copy(point).addScaledVector(normal, -0.12);
    _plane.setFromNormalAndCoplanarPoint(normal, _origin).applyMatrix4(mirror.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const { elements } = mirror.projectionMatrix;
    _corner.set((Math.sign(_clip.x) + elements[8]) / elements[0], (Math.sign(_clip.y) + elements[9]) / elements[5], -1, (1 + elements[10]) / elements[14]);
    _clip.multiplyScalar(2 / _clip.dot(_corner));
    elements[2] = _clip.x;
    elements[6] = _clip.y;
    elements[10] = _clip.z + 1;
    elements[14] = _clip.w;
  }

  dispose() {
    this.target.dispose();
  }
}
