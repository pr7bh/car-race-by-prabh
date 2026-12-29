import * as THREE from 'three';
import { BANDS } from './beat.js';

// The lights of a city at night, dancing to the song that is playing. Everything happens in a few numbers
// that the shaders read, so it costs next to nothing. Without music all lights are steady.

const STEPS = 64; // the last bass hits, as a strip of pixels
const STEP_TIME = 1 / 40;
const WAVE_SPEED = 105; // m/s at which a hit runs along the road, away from the player
const ROWS = 25; // of windows in the texture of the towers

const HEADER = `#include <common>
  uniform float music;
  uniform float levels[${BANDS}];`;

const WAVE = `
  uniform sampler2D waveMap;
  uniform float waveFrom, waveShift, circuit;
  varying float vAlong;
  float beatWave() {
    float away = abs(mod(vAlong - waveFrom + circuit * 0.5, circuit) - circuit * 0.5);
    float age = away / ${(WAVE_SPEED * STEP_TIME * STEPS).toFixed(1)};
    return texture2D(waveMap, vec2(age + waveShift, 0.5)).r * smoothstep(0.95, 0.5, age);
  }`;

export class CityLights {
  constructor(circuitLength) {
    this.history = new Uint8Array(STEPS);
    const waveMap = new THREE.DataTexture(this.history, STEPS, 1, THREE.RedFormat);
    waveMap.magFilter = waveMap.minFilter = THREE.LinearFilter;
    this.waveMap = waveMap;
    this.uniforms = {
      music: { value: 0 },
      levels: { value: new Float32Array(BANDS) },
      waveMap: { value: waveMap },
      waveFrom: { value: 0 },
      waveShift: { value: 0 },
      circuit: { value: circuitLength },
    };
    this.clock = 0;
    this.pulsing = []; // [function that takes a brightness, how it looks without music, on the hit, in between]
  }

  #patch(material, key, edit) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      edit(shader);
    };
    material.customProgramCacheKey = () => `city-${key}`;
    return material;
  }

  // Every bass hit runs along the road as a wave of light. `perMeter`: how much uv.y grows along the ribbon.
  wave(material, perMeter) {
    return this.#patch(material, `wave-${material.type}-${perMeter}`, (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vAlong;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvAlong = uv.y / ${perMeter.toFixed(4)};`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', HEADER + WAVE);
      shader.fragmentShader = material.isMeshBasicMaterial
        ? shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(1.0, 0.3 + 1.5 * beatWave(), music);')
        : shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float wave = beatWave();
          totalEmissiveRadiance = mix(totalEmissiveRadiance, diffuseColor.rgb * (0.05 + 0.85 * wave), music);
          diffuseColor.rgb *= mix(1.0, 0.5, music);`);
    });
  }

  // Skyscrapers turn into equalizers: their windows light up to the level of one band.
  // The whole number in uv.x says which one, see `band`.
  equalizer(material) {
    return this.#patch(material, 'equalizer', (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', HEADER)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float level = 0.06 + 0.94 * levels[int(clamp(floor(vMapUv.x), 0.0, ${(BANDS - 1).toFixed(1)}))];
          float row = (floor(vMapUv.y * ${ROWS}.6) + 0.5) / ${ROWS}.6;
          float lit = smoothstep(level + 0.02, level - 0.02, row);
          float edge = lit * smoothstep(level - 0.16, level, row); // brightest at the top of the column
          diffuseColor.rgb *= mix(1.0, mix(0.25, 0.4, lit), music);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 tint = mix(vec3(0.02, 0.62, 1.0), vec3(1.0, 0.04, 0.62), smoothstep(0.15, 0.95, row / max(level, 0.3)));
          float window = dot(totalEmissiveRadiance, vec3(0.6));
          vec3 column = mix(totalEmissiveRadiance, window * tint * (1.5 + 1.3 * edge), 0.86);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, mix(totalEmissiveRadiance * 0.22, column, lit), music);`);
    });
  }

  band(geometry, band) {
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setX(i, band + uv.getX(i) * 0.998);
    return geometry;
  }

  // Neon signs: eight in one texture, side by side, and each glows with its own band
  signs(material) {
    return this.#patch(material, 'signs', (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', HEADER)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float level = levels[int(clamp(floor(vMapUv.x * ${BANDS}.0), 0.0, ${(BANDS - 1).toFixed(1)}))];
          diffuseColor.rgb *= mix(1.0, 0.5 + 1.15 * level, music);`);
    });
  }

  // Anything else that has one brightness for all: `set` gets the factor for this moment
  pulse(set, rest, hit) {
    this.pulsing.push([set, rest, hit]);
  }

  color(material, rest = 0.6, hit = 1.6) {
    const base = material.color.clone();
    this.pulse((k) => material.color.copy(base).multiplyScalar(k), rest, hit);
    return material;
  }

  opacity(material, rest = 0.6, hit = 1.8) {
    const base = material.opacity;
    this.pulse((k) => { material.opacity = base * k; }, rest, hit);
    return material;
  }

  // `along`: how many meters from the start line the player is
  update(dt, beat, along) {
    const { uniforms, history } = this;
    const { pulse, presence } = beat;
    uniforms.music.value = presence;
    uniforms.levels.value.set(beat.levels);
    uniforms.waveFrom.value = along;
    this.clock += Math.min(dt, STEP_TIME * STEPS);
    while (this.clock >= STEP_TIME) {
      this.clock -= STEP_TIME;
      history.copyWithin(1, 0);
      history[0] = Math.min(255, pulse * 255);
      this.waveMap.needsUpdate = true;
    }
    uniforms.waveShift.value = (0.5 - this.clock / STEP_TIME) / STEPS;
    for (const [set, rest, hit] of this.pulsing) set(1 + ((rest + (hit - rest) * pulse) - 1) * presence);
  }

  dispose() {
    this.waveMap.dispose();
  }
}
