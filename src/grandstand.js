import * as THREE from 'three';
import { getCrowdFilm } from './assets.js';
import { LITE } from './scenery.js';
import { sceneTime } from './sky.js';

// Grandstands: concrete steps with plastic seats, a roof on steel arms, sponsor boards at the front, and
// spectators. In their own coordinates they look toward -z.

const WIDTH = 30;
const ROWS = 9;
const RISE = 0.72;
const DEPTH = 1.05;
const AISLES = [-5, 5];

const SPONSORS = [
  ['NITRO X', '#0a1730', '#28c8ff'],
  ['APEX GT', '#c41a1f', '#ffffff'],
  ['TURBO LAB', '#0f1a12', '#3ee87a'],
  ['VORTEX', '#f2b90c', '#16130a'],
];

// 15 m of boards
function createBoards() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const wide = canvas.width / SPONSORS.length;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  SPONSORS.forEach(([name, ground, ink], i) => {
    ctx.fillStyle = ground;
    ctx.fillRect(i * wide, 0, wide, 128);
    ctx.fillStyle = ink;
    ctx.font = 'italic 900 88px Impact, "Arial Narrow", sans-serif';
    ctx.fillText(name, (i + 0.5) * wide, 70, wide * 0.8);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'; // joints between the boards
    ctx.fillRect(i * wide - 2, 0, 4, 128);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = WIDTH / 15;
  map.anisotropy = 8;
  return map;
}

// At night the lamps under the roof shine on everything in the stand
function floodlit(material, light) {
  if (!light) return material;
  const patch = material.onBeforeCompile;
  const key = `${material.customProgramCacheKey()}-lit-${light}`;
  material.onBeforeCompile = (shader, renderer) => {
    patch(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vec3(${light.map((v) => v.toFixed(3)).join()});`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

function createSeatGeometry() {
  const w = 0.23;
  const quads = [
    [[-w, 0.42, 0], [w, 0.42, 0], [w, 0.4, -0.42], [-w, 0.4, -0.42]], // seat
    [[-w, 0.3, -0.03], [w, 0.3, -0.03], [w, 0.42, 0], [-w, 0.42, 0]],
    [[-w, 0.4, -0.4], [w, 0.4, -0.4], [w, 0.82, -0.48], [-w, 0.82, -0.48]], // back
    [[-w, 0.82, -0.48], [w, 0.82, -0.48], [w, 0.8, -0.52], [-w, 0.8, -0.52]],
    [[-w, 0.42, 0], [-w, 0.4, -0.4], [-w, 0.6, -0.44], [-w, 0.44, -0.2]], // sides
    [[w, 0.4, -0.4], [w, 0.42, 0], [w, 0.44, -0.2], [w, 0.6, -0.44]],
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(quads.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]).flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Returns `build()`, which makes one stand: { group, seats }, with the places where people stand or sit
export function createGrandstands({ night = false } = {}) {
  const light = night ? [0.2, 0.2, 0.22] : null;
  const concrete = floodlit(new THREE.MeshLambertMaterial({ color: 0x8d9299 }), night && [0.04, 0.04, 0.045]);
  const steps = floodlit(new THREE.MeshLambertMaterial({ name: 'steps', color: 0xc3c5c4 }), light);
  const steel = floodlit(new THREE.MeshStandardMaterial({ name: 'steel', color: 0xdfe4ea, roughness: 0.5, metalness: 0.2 }), night && [0.1, 0.1, 0.11]);
  const sheet = new THREE.MeshLambertMaterial({ name: 'roof', color: 0xc9ccd2 });
  const ceiling = floodlit(new THREE.MeshLambertMaterial({ color: 0xcfc4da }), light);
  const boards = night
    ? new THREE.MeshBasicMaterial({ map: createBoards(), color: 0xcccccc })
    : new THREE.MeshLambertMaterial({ map: createBoards() });
  const lamp = night ? new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.88).multiplyScalar(2.2) }) : steel;

  // The arms that carry the roof get thinner toward the front
  const arm = new THREE.BoxGeometry(0.2, 1, 11).translate(0, -0.5, 0);
  for (let i = 0; i < arm.attributes.position.count; i++) {
    if (arm.attributes.position.getY(i) < -0.5) arm.attributes.position.setY(i, arm.attributes.position.getZ(i) > 0 ? -0.85 : -0.25);
  }
  arm.computeVertexNormals();

  return function build() {
    const group = new THREE.Group();
    const seats = [];
    const add = (parent, geometry, material, x, y, z, shadow = true) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const box = (material, x, y, z, w, h, d, shadow, parent = group) => add(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z, shadow);

    for (let r = 0; r < ROWS; r++) {
      const top = 1.5 + r * RISE;
      const z = -4.6 + r * DEPTH;
      box(concrete, 0, top / 2, z, WIDTH, top, DEPTH);
      for (const x of AISLES) box(steps, x, top + RISE / 4, z + DEPTH / 2 - 0.2, 1.15, RISE / 2, 0.4, false);
      for (let x = -WIDTH / 2 + 0.4; x < WIDTH / 2 - 0.3; x += 0.6) {
        if (AISLES.every((aisle) => Math.abs(x - aisle) > 0.85)) seats.push([x, top, z + 0.02]);
      }
    }
    box(concrete, 0, -2.4, 0.05, WIDTH, 5, 10.6); // foundation on sloping ground
    box(concrete, 0, 4.7, 5.2, WIDTH, 9.4, 0.4);

    // Front: sponsor boards and a railing
    box(steel, 0, 1.72, -5.25, WIDTH + 0.2, 1, 0.12);
    add(group, new THREE.PlaneGeometry(WIDTH, 0.92).rotateY(Math.PI), boards, 0, 1.72, -5.33, false);
    for (const y of [2.5, 2.78]) box(steel, 0, y, -5.25, WIDTH + 0.2, 0.045, 0.045, false);
    for (let x = -WIDTH / 2; x <= WIDTH / 2; x += 2.5) box(steel, x, 2.5, -5.25, 0.045, 0.6, 0.045, false);

    const roof = new THREE.Group();
    roof.position.set(0, 11.3, 0.1);
    roof.rotation.x = 0.1;
    group.add(roof);
    box(sheet, 0, 0, 0, WIDTH + 2, 0.16, 11.6, true, roof);
    add(roof, new THREE.PlaneGeometry(WIDTH + 2, 11.6).rotateX(Math.PI / 2), ceiling, 0, -0.085, 0, false);
    box(steel, 0, -0.05, -5.8, WIDTH + 2, 0.42, 0.1, false, roof); // front edge
    for (const z of [-4, -1.6, 0.8, 3.2]) box(steel, 0, -0.16, z, WIDTH + 1.6, 0.14, 0.1, false, roof);
    for (let i = 0; i < 7; i++) {
      const x = -WIDTH / 2 + 0.6 + (i * (WIDTH - 1.2)) / 6;
      add(roof, arm, steel, x, -0.1, 0.1, false);
      box(steel, x, 5, 5.35, 0.3, 11.4, 0.34);
    }
    for (let i = 0; i < 6; i++) box(lamp, -12 + i * 4.8, -0.42, -3.4, 2.2, 0.1, 0.22, false, roof);
    return { group, seats };
  };
}

// Spectators: small films of real people with recorded movements, one flat card for each. All of their pictures
// are in one file, 15 per person: standing, sitting (2), clapping (4), cheering (8).
const FILM = { columns: 30, rows: 7, people: 14, pictures: 15, width: 1.24, height: 2.115 };

function createPeopleMaterial(cheer) {
  const material = new THREE.MeshLambertMaterial({ map: getCrowdFilm(), alphaTest: 0.4, alphaToCoverage: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sceneTime;
    shader.uniforms.uCheer = cheer;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 seat; // place, and a number that makes everybody different
        attribute vec2 who;  // the person, and whether they would rather sit
        uniform float uTime, uCheer;
        varying vec4 vPictures; // the picture now, and the next one
        varying float vNext, vTone;
        float chance(float n) { return fract(sin(seat.w * 91.7 + n) * 43758.5); }
        vec2 place(float picture) {
          float i = who.x * ${FILM.pictures}.0 + picture;
          vec2 at = vec2(mod(i, ${FILM.columns}.0), floor(i / ${FILM.columns}.0));
          vec2 corner = vec2(chance(1.0) < 0.5 ? uv.x : 1.0 - uv.x, 1.0 - uv.y);
          return vec2(1.0, -1.0) * (at + corner) / vec2(${FILM.columns}.0, ${FILM.rows}.0) + vec2(0.0, 1.0);
        }`)
      .replace('#include <beginnormal_vertex>', `
        vec3 toEye = normalize(vec3(cameraPosition.x - seat.x, 0.0, cameraPosition.z - seat.z));
        vec3 objectNormal = normalize(toEye + vec3(0.0, 1.1, 0.0));`)
      .replace('#include <begin_vertex>', `
        float first = 0.0, count = 1.0, time = 0.0;
        if (chance(2.0) < uCheer) {
          bool cheers = chance(3.0) < uCheer * uCheer + 0.12;
          first = cheers ? 7.0 : 3.0;
          count = cheers ? 8.0 : 4.0;
          time = uTime * (cheers ? 10.5 : 12.5) * (0.8 + 0.4 * chance(4.0)) + seat.w * 50.0;
        } else if (who.y > 0.5) {
          first = 1.0;
          count = 2.0;
          float turn = uTime * (0.1 + 0.12 * chance(5.0)) + seat.w * 50.0;
          time = floor(turn) + smoothstep(0.93, 1.0, fract(turn));
        }
        float now = mod(floor(time), count);
        vNext = fract(time);
        vPictures = vec4(place(first + now), place(first + mod(now + 1.0, count)));
        vTone = 0.9 + 0.35 * chance(6.0);
        float tall = 0.94 + 0.1 * chance(7.0);
        vec3 transformed = seat.xyz + vec3(toEye.z, 0.0, -toEye.x) * position.x * tall + vec3(0.0, position.y * tall, 0.0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vPictures;\nvarying float vNext, vTone;')
      .replace('#include <map_fragment>', `
        vec4 person = mix(texture2D(map, vPictures.xy), texture2D(map, vPictures.zw), vNext);
        // Far away most of a pixel is air, and people would get thinner and thinner
        vec2 texel = vPictures.xy * vec2(textureSize(map, 0));
        float level = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
        diffuseColor *= vec4(person.rgb * vTone, person.a * (1.0 + level * 0.3));`);
  };
  material.customProgramCacheKey = () => 'crowd';
  return material;
}

// `stands` holds the seats of every stand as matrices, each looking toward its own +z
export function createCrowd(stands, { night = false, colors, rand }) {
  const group = new THREE.Group();
  const cheer = { value: 0.25 };
  const people = floodlit(createPeopleMaterial(cheer), night ? [0.34, 0.33, 0.34] : null);
  const plastic = floodlit(new THREE.MeshLambertMaterial({ name: 'seats', side: THREE.DoubleSide }), night ? [0.2, 0.2, 0.22] : null);
  const card = new THREE.PlaneGeometry(FILM.width, FILM.height).translate(0, FILM.height / 2, 0);
  const seatGeometry = createSeatGeometry();
  const palette = colors.map((c) => new THREE.Color(c));
  const at = new THREE.Vector3();

  for (const seats of stands) {
    const chairs = new THREE.InstancedMesh(seatGeometry, plastic, seats.length);
    const places = [];
    const who = [];
    seats.forEach((matrix, i) => {
      chairs.setMatrixAt(i, matrix);
      chairs.setColorAt(i, palette[Math.floor(rand() ** 2.5 * palette.length)]);
      if (rand() < (LITE ? 0.5 : 0.12)) return; // nobody here
      at.setFromMatrixPosition(matrix);
      places.push(at.x + (rand() - 0.5) * 0.14, at.y, at.z + (rand() - 0.5) * 0.14, rand());
      who.push(Math.floor(rand() * FILM.people), rand() < 0.72 ? 1 : 0);
    });
    chairs.receiveShadow = true;
    chairs.computeBoundingSphere();

    const geometry = new THREE.InstancedBufferGeometry().copy(card);
    geometry.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(places), 4));
    geometry.setAttribute('who', new THREE.InstancedBufferAttribute(new Float32Array(who), 2));
    geometry.instanceCount = who.length / 2;
    geometry.boundingSphere = chairs.boundingSphere.clone();
    geometry.boundingSphere.radius += 2;
    const crowd = new THREE.Mesh(geometry, people);
    crowd.receiveShadow = true;
    group.add(chairs, crowd);
  }
  return { group, setCheer: (v) => { cheer.value = v; } };
}
