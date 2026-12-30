import * as THREE from 'three';
import { getAsphaltGrain } from './assets.js';
import { LITE } from './scenery.js';

const SIZE = 1.35; // meters that the picture of the grain shows

// Gives a material the grain of real asphalt, here in two sizes on top of each other, so nobody sees that it
// repeats. Phones make do with one. `width` and `length`: meters from one end of the uv coordinates to the other.
export function addGrain(material, width, length) {
  material.normalMap = getAsphaltGrain();
  const { onBeforeCompile } = material;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile.call(material, shader, renderer);
    shader.uniforms.grainSize = { value: new THREE.Vector2(width, length).divideScalar(SIZE) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 grainSize;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 onRoad = vNormalMapUv * grainSize;
        vec3 stones = texture2D(normalMap, onRoad).xyz${LITE ? '' : ' * 0.6 + texture2D(normalMap, onRoad.yx * 0.43 + 0.3).yxz * 0.4'};
        diffuseColor.rgb *= 0.25 + 1.5 * stones.z;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = vec3((stones.xy * 2.0 - 1.0) * normalScale * 1.5, 1.0);
        normal = normalize(tbn * mapN);`);
  };
  material.customProgramCacheKey = () => `${key}|grain`;
}
