import * as THREE from 'three';

// What the camera does to the finished picture: it stretches and smears toward the edges while a nitro burns,
// a crash sends a wave through it, and slow motion gives it the look of a film. Costs nothing while none of it is on.

const WAVE_TIME = 0.55; // seconds until the wave has left the picture

const _size = new THREE.Vector2();

export class Lens {
  constructor(lite) {
    this.rush = 0; // 0..1 and a little more for the first moment
    this.film = 0; // 0..1
    this.wave = Infinity; // seconds since a crash
    this.picture = null;
    this.uniforms = {
      picture: { value: null },
      center: { value: new THREE.Vector2(0.5, 0.55) }, // the point everything rushes away from
      crash: { value: new THREE.Vector2(0.5, 0.45) },
      aspect: { value: 1 },
      rush: { value: 0 },
      film: { value: 0 },
      wave: { value: new THREE.Vector2() }, // how wide, how strong
    };
    const triangle = new THREE.BufferGeometry(); // covers the whole screen
    triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    const pass = new THREE.Mesh(triangle, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      defines: { SAMPLES: lite ? 7 : 14 },
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = position.xy * 0.5 + 0.5;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D picture;
        uniform vec2 center, crash, wave;
        uniform float aspect, rush, film;
        varying vec2 vUv;
        void main() {
          vec2 square = vec2(aspect, 1.0);
          vec2 at = vUv;

          vec2 out_ = (vUv - crash) * square;
          float far = length(out_);
          float ring = (far - wave.x) * 9.0;
          at -= out_ / max(far, 0.001) / square * exp(-ring * ring) * wave.y;

          vec2 from = at - center;
          float edge = smoothstep(0.24, 1.1, length(from * square) / length(0.5 * square));
          vec2 pull = from * edge * rush;
          at -= pull * 0.13; // the edges are stretched outward

          float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec3 color = vec3(0.0);
          for (int i = 0; i < SAMPLES; i++) {
            float t = (float(i) + grain) / float(SAMPLES);
            vec3 c = texture2D(picture, at - pull * 0.24 * t).rgb;
            color += c * c * vec3(1.5 - t, 1.0, 0.5 + t); // red smears less than blue, as in a cheap lens
          }
          color = sqrt(color / float(SAMPLES));

          color += vec3(0.0, 0.07, 0.2) * edge * edge * rush;
          float grey = dot(color, vec3(0.3, 0.59, 0.11));
          color = mix(color, mix(vec3(grey), color, 0.62), film);
          color = mix(color, color * color * (3.0 - 2.0 * color), 0.55 * film);
          color *= mix(vec3(1.0), vec3(1.05, 1.01, 0.95), film);
          color *= 1.0 - edge * (0.22 * min(rush, 1.0) + 0.42 * film);
          gl_FragColor = vec4(color + (grain - 0.5) / 255.0, 1.0);
        }`,
    }));
    pass.frustumCulled = false;
    this.scene.add(pass);
  }

  // A crash at this point of the screen, 0..1 from the bottom left
  shake(x, y) {
    this.wave = 0;
    this.uniforms.crash.value.set(THREE.MathUtils.clamp(x, 0, 1), THREE.MathUtils.clamp(y, 0, 1));
  }

  update(dt) {
    this.wave += dt;
  }

  get active() {
    return this.rush > 0.01 || this.film > 0.01 || this.wave < WAVE_TIME;
  }

  // Changes the picture that has just been drawn
  draw(renderer, aspect) {
    renderer.getDrawingBufferSize(_size);
    if (!this.picture || this.picture.image.width !== _size.x || this.picture.image.height !== _size.y) {
      this.picture?.dispose();
      this.picture = new THREE.FramebufferTexture(_size.x, _size.y);
      this.picture.minFilter = this.picture.magFilter = THREE.LinearFilter;
      this.uniforms.picture.value = this.picture;
    }
    renderer.copyFramebufferToTexture(this.picture);
    const t = Math.min(1, this.wave / WAVE_TIME);
    this.uniforms.wave.value.set(0.04 + 1.1 * t, 0.055 * (1 - t) ** 1.5 * Math.min(1, t * 8));
    this.uniforms.aspect.value = aspect;
    this.uniforms.rush.value = this.rush;
    this.uniforms.film.value = this.film;
    renderer.render(this.scene, this.camera);
  }
}
