import * as THREE from 'three';

// Wheels that roll and steer. The four wheels of a car are drawn together, one mesh per material, and
// the graphics card turns each of them around its hub. That is far cheaper than moving every part of
// every wheel on its own.

// The road is drawn 4 cm above the line that all cars follow. Raised by this much, their tires stand on it.
export const ROAD_HEIGHT = 0.03;

// Hubs in the car files: [x of the left one, x of the right one, height, z], +z is the front of the car. The
// front wheels steer around theirs, and in two of the files they are turned to the side already (`steered`,
// in radians). `still` is the material of the brake calipers, which steer along but never roll.
export const WHEELS = {
  viper: {
    nodes: ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'],
    front: [0.838, -0.824, 0.3594, 1.155], rear: [0.816, -0.819, 0.358, -1.4957], steered: 0, spokes: 5,
  },
  apex911: {
    nodes: ['Cylinder001', 'Cylinder000'], still: 'Material.001',
    front: [0.627, -0.666, -0.3043, 1.2739], rear: [0.736, -0.766, -0.3043, -1.1672], steered: -0.353, spokes: 10,
  },
  valkyrie: {
    nodes: ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'], still: 'Brake',
    front: [0.976, -0.977, 0.3838, 1.4849], rear: [0.983, -0.982, 0.3838, -1.314], steered: -0.5236, spokes: 5,
  },
};

const DECLARE = `#include <common>
  uniform float rolled, steer, steered;
  uniform vec4 frontHub, rearHub;
  mat3 aroundX(float a) { return mat3(1.0, 0.0, 0.0, 0.0, cos(a), sin(a), 0.0, -sin(a), cos(a)); }
  mat3 aroundY(float a) { return mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a)); }`;

const TURN_NORMAL = `#include <beginnormal_vertex>
  bool isFront = position.z > 0.0;
  mat3 wheelTurn = aroundX(rolled);
  if (isFront) wheelTurn = aroundY(steer) * wheelTurn * aroundY(-steered);
  objectNormal = wheelTurn * objectNormal;
  #ifdef USE_TANGENT
    objectTangent = wheelTurn * objectTangent;
  #endif`;

const TURN_POSITION = `#include <begin_vertex>
  vec4 axle = isFront ? frontHub : rearHub;
  vec3 hub = vec3(position.x > 0.0 ? axle.x : axle.y, axle.zw);
  transformed = hub + wheelTurn * (transformed - hub);`;

function turnOnGpu(shader) {
  Object.assign(shader.uniforms, this.userData.wheel);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', DECLARE)
    .replace('#include <beginnormal_vertex>', TURN_NORMAL)
    .replace('#include <begin_vertex>', TURN_POSITION);
}

// The wheels of one car: `parts` as merged for its model, `materialOf(part)` gives the material of each.
// Until `turn` is called they stand as in the file.
export function createWheels(model, parts, materialOf) {
  const { front, rear, steered, still } = WHEELS[model];
  const rolled = { value: 0 };
  const steer = { value: steered };
  const place = { steered: { value: steered }, frontHub: { value: new THREE.Vector4(...front) }, rearHub: { value: new THREE.Vector4(...rear) } };

  const meshes = parts.map((part) => {
    const material = materialOf(part).clone();
    material.userData = { wheel: { ...place, steer, rolled: material.name === still ? { value: 0 } : rolled } };
    material.onBeforeCompile = turnOnGpu;
    return new THREE.Mesh(part.geometry, material);
  });
  return {
    meshes,
    turn(rolledBy, steerBy) {
      rolled.value = rolledBy;
      steer.value = steerBy;
    },
  };
}

// The angle of a wheel after the car has moved on by `distance`. In one picture it never turns further than
// a part of the way to the next spoke, or a fast wheel would seem to stand still or run backwards, as in films.
export function roll(angle, distance, radius, spokes) {
  const most = (0.38 * Math.PI * 2) / spokes;
  return (angle + THREE.MathUtils.clamp(distance / radius, -most, most)) % (Math.PI * 2);
}
