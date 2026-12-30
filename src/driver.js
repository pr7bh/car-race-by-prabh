import * as THREE from 'three';
import { getDriverModel } from './assets.js';

// The people in the cars one can look into. Their hands are on the steering wheel, and they look into the bends.

// Middle of the steering wheel, and how far they lean back
const SEATS = {
  viper: { at: [0.365, 0.85, 0.38], lean: 0.06 },
  valkyrie: { at: [0, 0.7, 0.75], lean: 0.2 },
};

export function createDriver(carId, teamHex) {
  const geometry = getDriverModel();
  const seat = SEATS[carId];
  if (!geometry || !seat) return null;

  const look = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ name: 'driver', vertexColors: true, roughness: 1, envMapIntensity: 0.8 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLook = look;
    shader.uniforms.uTeam = { value: new THREE.Color(teamHex) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 _part; // wears the color of the team, belongs to the head
        uniform float uLook;
        varying float vTeam, vHead;
        varying vec3 vAt;`)
      .replace('#include <beginnormal_vertex>', `
        vAt = position;
        vTeam = _part.x;
        vHead = _part.y;
        mat2 turned = mat2(cos(uLook), -sin(uLook), sin(uLook), cos(uLook));
        vec3 objectNormal = normal;
        if (_part.y > 0.5) objectNormal.xz = turned * objectNormal.xz;`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        vec2 neck = vec2(0.0, -0.49);
        if (_part.y > 0.5) transformed.xz = neck + turned * (transformed.xz - neck);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTeam;\nvarying float vTeam, vHead;\nvarying vec3 vAt;')
      .replace('#include <color_fragment>', `
        float across = abs(vAt.x);
        // Two stripes over the helmet
        float stripe = vHead * step(0.4, vColor.r) * smoothstep(0.014, 0.018, across) * (1.0 - smoothstep(0.052, 0.056, across));
        diffuseColor.rgb *= mix(vColor.rgb, uTeam * 0.8, max(vTeam * vColor.r, stripe));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a;');
  };
  material.customProgramCacheKey = () => 'driver';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.fromArray(seat.at);
  mesh.rotation.x = -seat.lean;
  return {
    mesh,
    // `steer` is the angle of the front wheels; the head follows it calmly
    look(steer) { look.value += (steer * 0.95 - look.value) * 0.08; },
  };
}
