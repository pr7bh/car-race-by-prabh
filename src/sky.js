import * as THREE from 'three';

// Seconds since start, shared by every shader that animates (clouds, wind, crowd)
export const sceneTime = { value: 0 };

function hash(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth value noise in 0..1. With `period` it tiles seamlessly.
export function noise2(x, y, seed = 1, period = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const wrap = (v) => (period ? ((v % period) + period) % period : v);
  const x0 = wrap(ix), x1 = wrap(ix + 1), y0 = wrap(iy), y1 = wrap(iy + 1);
  const a = hash(x0, y0, seed), b = hash(x1, y0, seed);
  const c = hash(x0, y1, seed), d = hash(x1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm(x, y, octaves = 4, seed = 1, period = 0) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise2(x, y, seed + o, period) * amp;
    total += amp;
    amp *= 0.5;
    x *= 2;
    y *= 2;
    period *= 2;
  }
  return sum / total;
}

let noiseTexture = null;

// Tileable cloud noise, generated once and reused by the sky and the water
export function getNoiseTexture() {
  if (noiseTexture) return noiseTexture;
  const S = 256;
  const values = new Float32Array(S * S);
  let min = 1;
  let max = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = fbm((x / S) * 6, (y / S) * 6, 6, 11, 6);
      values[y * S + x] = v;
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
  }
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < values.length; i++) {
    const v = Math.round(((values[i] - min) / (max - min)) * 255);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  noiseTexture = new THREE.DataTexture(data, S, S);
  noiseTexture.wrapS = noiseTexture.wrapT = THREE.RepeatWrapping;
  noiseTexture.magFilter = THREE.LinearFilter;
  noiseTexture.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTexture.generateMipmaps = true;
  noiseTexture.userData.shared = true;
  noiseTexture.needsUpdate = true;
  return noiseTexture;
}

let waveNormals = null;

// Tileable normal map of water ripples, derived from the same noise
function getWaveNormals() {
  if (waveNormals) return waveNormals;
  const src = getNoiseTexture().image;
  const S = src.width;
  const at = (x, y) => src.data[(((y + S) % S) * S + ((x + S) % S)) * 4];
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      data[i] = THREE.MathUtils.clamp(128 + (at(x - 1, y) - at(x + 1, y)) * 7, 0, 255);
      data[i + 1] = THREE.MathUtils.clamp(128 + (at(x, y - 1) - at(x, y + 1)) * 7, 0, 255);
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
  }
  waveNormals = new THREE.DataTexture(data, S, S);
  waveNormals.wrapS = waveNormals.wrapT = THREE.RepeatWrapping;
  waveNormals.magFilter = THREE.LinearFilter;
  waveNormals.minFilter = THREE.LinearMipmapLinearFilter;
  waveNormals.generateMipmaps = true;
  waveNormals.anisotropy = 8;
  waveNormals.userData.shared = true;
  waveNormals.needsUpdate = true;
  return waveNormals;
}

// Sea with rippling sky reflections, sun glitter, turquoise shallows and foam along the beach. At
// night it mirrors the skyline. `depth` is a height map of the terrain under the water.
export function createWater(def, { depth, skyline = null }) {
  const night = def.theme === 'night';
  const material = new THREE.ShaderMaterial({
    transparent: true,
    fog: false,
    defines: skyline ? { SKYLINE: '' } : {},
    uniforms: {
      waves: { value: getWaveNormals() },
      time: sceneTime,
      deepColor: { value: new THREE.Color(def.waterColor) },
      shallowColor: { value: new THREE.Color(def.shallowColor || def.waterColor) },
      topColor: { value: new THREE.Color(def.skyTop) },
      midColor: { value: new THREE.Color(def.skyMid) },
      horizonColor: { value: new THREE.Color(def.fogColor) },
      sunDir: { value: def.sunPos.clone().normalize() },
      sunColor: { value: new THREE.Color(def.sunColor) },
      fogDensity: { value: def.fogDensity },
      glitter: { value: night ? 0.25 : 1.6 },
      foam: { value: night ? 0 : 1 },
      depthMap: { value: depth.map },
      depthArea: { value: new THREE.Vector4(depth.x, depth.z, depth.size, depth.range) },
      skyline: { value: skyline },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: `
      uniform sampler2D waves, depthMap, skyline;
      uniform float time, fogDensity, glitter, foam;
      uniform vec3 deepColor, shallowColor, topColor, midColor, horizonColor, sunDir, sunColor;
      uniform vec4 depthArea;
      varying vec3 vWorld;
      void main() {
        vec3 toCam = cameraPosition - vWorld;
        float dist = length(toCam);
        vec3 v = toCam / dist;
        vec2 p = vWorld.xz;
        vec2 slope = texture2D(waves, p * 0.011 + time * vec2(0.006, 0.004)).xy
                   + texture2D(waves, p * 0.037 - time * vec2(0.011, -0.008)).xy
                   + texture2D(waves, p * 0.12 + time * vec2(0.02, 0.026)).xy * 0.8 - 1.4;
        vec3 n = normalize(vec3(slope.x * 0.42, 1.0, slope.y * 0.42));
        float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 r = reflect(-v, n);
        r.y = abs(r.y);
        vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.26, r.y));
        sky = mix(sky, topColor, smoothstep(0.14, 0.8, r.y));
        #ifdef SKYLINE
          vec2 at = vec2(atan(r.x, r.z) / 6.2831853, (r.y / length(r.xz) * 620.0 + 7.0) / 130.0);
          vec4 city = textureLod(skyline, at, 1.6);
          sky = mix(sky, city.rgb * 1.5, city.a * step(at.y, 1.0));
        #endif

        vec2 uv = (p - depthArea.xy) / depthArea.z;
        float depth = texture2D(depthMap, uv).r * depthArea.w;
        vec3 body = mix(shallowColor, deepColor, smoothstep(0.0, 6.0, depth));
        vec3 col = mix(body * (0.88 + slope.x * 0.3), sky, clamp(fresnel, 0.0, 0.85));

        float s = max(dot(r, sunDir), 0.0);
        col += sunColor * (pow(s, 260.0) * 2.0 + pow(s, 24.0) * 0.12) * glitter;

        // Waves rolling onto the beach
        float surf = sin(depth * 5.0 + time * 1.1 + slope.x * 5.0) * 0.5 + 0.5;
        float edge = (1.0 - smoothstep(0.0, 1.5, depth)) * smoothstep(0.45, 0.85, surf) + (1.0 - smoothstep(0.0, 0.3, depth));
        col = mix(col, vec3(0.93, 0.97, 1.0), clamp(edge, 0.0, 1.0) * foam * 0.85);

        float fog = 1.0 - exp(-fogDensity * fogDensity * dist * dist);
        gl_FragColor = vec4(mix(col, horizonColor, fog), mix(0.62, 1.0, smoothstep(0.0, 4.0, depth)));
        #include <colorspace_fragment>
      }
    `,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2), material);
  water.name = 'water';
  water.position.set(depth.x + depth.size / 2, def.waterY, depth.z + depth.size / 2);
  return water;
}

// Sky dome with a layered gradient, sun glow and drifting, sun-lit clouds. The horizon uses the
// fog color, so distant scenery melts into it without a visible edge.
export function createSky(def) {
  const group = new THREE.Group();
  const night = def.theme === 'night';
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    defines: def.rainy ? { STORM: '' } : {},
    uniforms: {
      flash: { value: 0 }, // lightning
      flashDir: { value: new THREE.Vector3(0, 1, 0) },
      noiseMap: { value: getNoiseTexture() },
      time: sceneTime,
      topColor: { value: new THREE.Color(def.skyTop) },
      midColor: { value: new THREE.Color(def.skyMid) },
      horizonColor: { value: new THREE.Color(def.fogColor) },
      sunDir: { value: def.sunPos.clone().normalize() },
      sunColor: { value: new THREE.Color(def.sunColor) },
      cloudLit: { value: new THREE.Color(def.cloudLit) },
      cloudShade: { value: new THREE.Color(def.cloudShade) },
      cloudCover: { value: def.cloudCover },
      glow: { value: night ? 0.25 : 1.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        // Rotation only, pushed to the far plane: the sky is always infinitely far away
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      uniform sampler2D noiseMap;
      uniform float time, cloudCover, glow, flash;
      uniform vec3 topColor, midColor, horizonColor, sunDir, sunColor, cloudLit, cloudShade, flashDir;
      varying vec3 vDir;
      float cloudNoise(vec2 p) {
        vec2 drift = vec2(time * 0.0016, time * 0.0007);
        return texture2D(noiseMap, p * 0.11 + drift).r * 0.68
             + texture2D(noiseMap, p * 0.47 + drift * 2.1).r * 0.32;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.26, h));
        col = mix(col, topColor, smoothstep(0.14, 0.8, h));

        float s = max(dot(d, sunDir), 0.0);
        col += sunColor * (pow(s, 6.0) * 0.1 + pow(s, 60.0) * 0.3) * glow;

        // Clouds on a flat layer overhead, shaded by comparing the density towards the sun
        vec2 p = d.xz / (max(d.y, 0.012) + 0.14);
        float n = cloudNoise(p);
        float toSun = cloudNoise(p + normalize(sunDir.xz) * 0.35);
        float density = smoothstep(cloudCover, cloudCover + 0.24, n);
        float light = clamp(0.62 + (n - toSun) * 3.2, 0.0, 1.0);
        vec3 cloud = mix(cloudShade, cloudLit, light) + sunColor * pow(s, 9.0) * 0.2 * glow;
        density *= smoothstep(0.02, 0.2, d.y) * 0.94;

        col += sunColor * smoothstep(0.99925, 0.9997, s) * mix(1.2, 5.0, glow) * (1.0 - density);
        col = mix(col, cloud, density);

        #ifdef STORM
          // Lightning lights up the clouds from inside, most of all where it comes from
          float near = max(dot(d, flashDir), 0.0);
          float thick = smoothstep(cloudCover - 0.3, cloudCover + 0.3, n);
          col += vec3(0.55, 0.66, 1.0) * flash * (0.07 + 0.3 * pow(near, 5.0) + 0.75 * pow(near, 50.0)) * (0.25 + thick);
        #endif

        // A little dither hides banding in the smooth gradient
        col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  dome.frustumCulled = false;
  dome.renderOrder = 10; // after other opaque objects, so hidden sky pixels are never shaded
  group.add(dome);
  group.userData.uniforms = material.uniforms;

  if (night && !def.rainy) {
    const COUNT = 1100;
    const positions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const y = 0.08 + Math.random() * 0.92;
      const r = Math.sqrt(1 - y * y) * 800;
      positions.set([Math.cos(theta) * r, y * 800, Math.sin(theta) * r], i * 3);
      const b = 0.25 + Math.pow(Math.random(), 3) * 0.75;
      colors.set([b * (0.85 + Math.random() * 0.15), b * 0.92, b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    group.add(new THREE.Points(geo, new THREE.PointsMaterial({
      size: 1.9, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    })));
  }
  return group;
}

// Small scene with the sky of a track above its ground color, to capture reflections from
export function createSkyEnvironment(def) {
  const scene = new THREE.Scene();
  const sky = createSky(def);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: def.envGround, fog: false })
  );
  ground.position.y = -1.5;
  scene.add(sky, ground);
  return {
    scene,
    dispose() {
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    },
  };
}
