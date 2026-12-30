import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

const texLoader = new THREE.TextureLoader();
const hdrLoader = new HDRLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

const isMobile = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
const MAX_ANISO = isMobile ? 4 : 8;

const cache = {
  cars: {},
  carLoads: {},
  carPromises: {},
  marshal: null,
  marshalPromise: null,
  traffic: null,
  trafficPromise: null,
  hdri: {},
  hdriPromises: {},
  pbr: {},
  pictures: {},
  driver: null,
  driverPromise: null,
};

const CAR_GLB_URLS = {
  viper: '/models/ferrari.glb',
  apex911: '/models/porsche911.glb',
  valkyrie: '/models/valkyrie.glb',
};

function withTimeout(promise, ms, fallback = null) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Resolves whenever the car arrives, even after the loading screen stopped waiting (null: it can't be loaded)
export function loadCarModel(carId) {
  const url = CAR_GLB_URLS[carId] || CAR_GLB_URLS.viper;
  cache.carLoads[carId] ??= new Promise((resolve) => {
    gltfLoader.load(
      url,
      (gltf) => {
        cache.cars[carId] = gltf.scene;
        resolve(gltf.scene);
      },
      undefined,
      (err) => {
        console.warn(`Car GLB (${carId}) fallback:`, err);
        resolve(null);
      }
    );
  });
  return cache.carLoads[carId];
}

export function preloadCarModel(carId) {
  if (cache.cars[carId]) return Promise.resolve(cache.cars[carId]);
  cache.carPromises[carId] ??= withTimeout(loadCarModel(carId), 12000, null);
  return cache.carPromises[carId];
}

// Strictly return ONLY the exact requested car GLB (never cross-fallback a different model with a different axis!)
export function getCarTemplate(carId) {
  return cache.cars[carId] || null;
}

export function preloadAllCars(onEachLoaded = null) {
  return Promise.all(
    Object.keys(CAR_GLB_URLS).map((id) =>
      preloadCarModel(id).then((scene) => {
        if (scene && onEachLoaded) onEachLoaded(id, scene);
        return scene;
      })
    )
  );
}

// The license of the race starter's model doesn't allow offering it as a separate 3D file, so it is
// stored scrambled. Doing the same again restores the .glb.
function unscramble(buffer) {
  const bytes = new Uint8Array(buffer);
  let key = 23063;
  for (let i = 0; i < bytes.length; i++) {
    key = (key * 75 + 74) % 65537;
    bytes[i] ^= key & 255;
  }
  return buffer;
}

// Seen from far away, one pixel covers several parts of a texture, and her small bikini would blend into the
// skin around it. Her triangles are tiny by then, so the color comes from their corners instead.
function keepColorsApart(material) {
  material.onBeforeCompile = (shader) => {
    // `centroid`: never from outside the triangle, no matter how small it is
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D map;\ncentroid varying vec3 vCorners;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCorners = textureLod(map, vMapUv, 2.0).rgb;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\ncentroid varying vec3 vCorners;')
      .replace('#include <map_fragment>', `
        vec2 texel = vMapUv * vec2(textureSize(map, 0));
        float covered = max(length(dFdx(texel)), length(dFdy(texel))); // pixels of the texture in one on screen
        diffuseColor.rgb *= mix(texture2D(map, vMapUv).rgb, vCorners, smoothstep(12.0, 30.0, covered));
      `);
  };
}

// Resolves whenever the race starter arrives, even after the loading screen stopped waiting
export function loadMarshal() {
  if (cache.marshal) return Promise.resolve(cache.marshal);
  cache.marshalPromise ??= fetch('/models/starter.bin')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.arrayBuffer();
    })
    .then((buffer) => gltfLoader.parseAsync(unscramble(buffer), ''))
    .then((gltf) => {
      gltf.scene.traverse((o) => { if (o.material?.map) keepColorsApart(o.material); });
      return (cache.marshal = gltf);
    })
    .catch((err) => {
      console.warn('Race starter failed to load:', err);
      return null;
    });
  return cache.marshalPromise;
}

export function preloadMarshal() {
  return withTimeout(loadMarshal(), 12000, null);
}

// The everyday cars, all in one file. They are not needed before the first race, so nothing waits for them
// until then. Resolves to null if they can't be loaded; there is no traffic then, and the next race tries again.
export function loadTraffic() {
  if (cache.traffic) return Promise.resolve(cache.traffic);
  cache.trafficPromise ??= gltfLoader.loadAsync('/models/traffic.glb').then(({ scene }) => {
    const kinds = {};
    let map = null;
    for (const node of scene.children) {
      kinds[node.name] = { ...node.userData };
      for (const mesh of node.children) {
        kinds[node.name][mesh.name.split('-')[1]] = mesh.geometry;
        map ??= mesh.material.map;
      }
    }
    return (cache.traffic = { kinds, map });
  }).catch((err) => {
    console.warn('Traffic failed to load:', err);
    cache.trafficPromise = null;
    return null;
  });
  return cache.trafficPromise;
}

export const getTrafficModels = () => cache.traffic;

// The people at the wheel. Resolves to null if they can't be loaded; the cars are empty then.
export function loadDriver() {
  cache.driverPromise ??= gltfLoader.loadAsync('/models/driver.glb').then(({ scene }) => {
    scene.traverse((o) => { if (o.isMesh) cache.driver = o.geometry; });
    return cache.driver;
  }).catch((err) => {
    console.warn('Drivers failed to load:', err);
    cache.driverPromise = null;
    return null;
  });
  return cache.driverPromise;
}

export const getDriverModel = () => cache.driver;

// Night tracks reflect city lights from a photo, day tracks reflect their own sky (see main.js)
const HDRI_URLS = {
  neon: '/hdri/night.hdr',
  tokyo: '/hdri/night.hdr',
};

export function getHDRIUrl(themeId) {
  return HDRI_URLS[themeId];
}

export function getLoadedHDRI(themeId) {
  return cache.hdri[getHDRIUrl(themeId)] || null;
}

// The source image is only needed until its reflection map has been generated
export function releaseHDRI(themeId) {
  const url = getHDRIUrl(themeId);
  if (cache.hdri[url]) cache.hdri[url].dispose();
  delete cache.hdri[url];
  delete cache.hdriPromises[url];
}

export function loadHDRI(themeId) {
  const url = getHDRIUrl(themeId);
  if (cache.hdriPromises[url]) return cache.hdriPromises[url];
  const raw = new Promise((resolve) => {
    hdrLoader.load(
      url,
      (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        cache.hdri[url] = tex;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
  cache.hdriPromises[url] = withTimeout(raw, 10000, null).then((tex) => {
    if (!tex) delete cache.hdriPromises[url]; // allow a retry
    return tex;
  });
  return cache.hdriPromises[url];
}

// A picture that is not here yet would be black, and so would everything it lies on. Until then its average
// color stands in for it.
const AVERAGE = { grass: [153, 133, 92], snow: [166, 165, 167], rock: [170, 157, 143], bark: [100, 91, 71] };
const FLAT = [128, 128, 255]; // the same for normals

function loadTex(url, isColor, repeatX, repeatY, aniso, standIn, onDone) {
  const t = texLoader.load(url, () => {
    t.dispose(); // it had the size of the stand-in
    onDone();
  }, undefined, onDone);
  if (standIn) {
    t.image = new ImageData(new Uint8ClampedArray([...standIn, 255]), 1, 1);
    t.needsUpdate = true;
  }
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = Math.min(aniso, MAX_ANISO);
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true; // cached across tracks: never disposed with one
  return t;
}

export function getPBRSet(name, repeatX = 1, repeatY = 1) {
  const key = `${name}_${repeatX}_${repeatY}`;
  if (cache.pbr[key]) return cache.pbr[key];
  const base = `/textures/${name}`;
  const set = {};
  const load = (slot, suffix, isColor, standIn) => new Promise((resolve) => {
    set[slot] = loadTex(`${base}_${suffix}.jpg`, isColor, repeatX, repeatY, MAX_ANISO, standIn, resolve);
  });
  set.ready = Promise.all([load('map', 'diff', true, AVERAGE[name]), load('normalMap', 'nor', false, FLAT)]);
  cache.pbr[key] = set;
  return set;
}

// Only one circuit has mountains, so the loading screen doesn't wait for their snow and rock
export const loadMountains = () => Promise.all([getPBRSet('snow').ready, getPBRSet('rock').ready]);

// A picture on its own. `userData.ready` resolves when it is here, or if it can't be loaded.
function getPicture(name, isColor, aniso, standIn) {
  if (!cache.pictures[name]) {
    const ready = new Promise((resolve) => {
      cache.pictures[name] = loadTex(`/textures/${name}.webp`, isColor, 1, 1, aniso, standIn, resolve);
    });
    cache.pictures[name].userData.ready = ready;
  }
  return cache.pictures[name];
}

// Fine grain of asphalt, as large as in reality. Red and green: the normal, blue: how light the stones are.
export const getAsphaltGrain = () => getPicture('asphalt_grain', false, MAX_ANISO, [128, 128, 128]);

// Small films of the spectators (see createCrowd). Nobody is there until it is.
export const getCrowdFilm = () => getPicture('crowd', true, 2);

// Progress-tracked preloader for smooth, stall-free startup experience
export async function preloadAllGameAssets(onProgress = () => {}) {
  const tasks = [
    { label: 'Rolling out the cars', run: () => preloadCarModel('viper') },
    { label: 'Rolling out the cars', run: () => preloadCarModel('apex911') },
    { label: 'Rolling out the cars', run: () => preloadCarModel('valkyrie') },
    { label: 'Calling the race starter', run: () => preloadMarshal() },
    { label: 'Laying the asphalt', run: () => withTimeout(getAsphaltGrain().userData.ready, 8000) },
    { label: 'Planting the trees', run: () => withTimeout(Promise.all([getPBRSet('grass', 60, 60).ready, getPBRSet('bark', 1, 3).ready]), 8000) },
  ];

  let completed = 0;
  const total = tasks.length + 1; // +1 reserved for scene build & shader warm-up

  const report = (label) => {
    const pct = Math.min(92, Math.round((completed / total) * 100));
    onProgress({ pct, label });
  };

  report('Opening the garage');

  // Run all downloads in parallel with smooth per-completion progress reporting
  await Promise.all(
    tasks.map((task) =>
      task.run().finally(() => {
        completed += 1;
        report(task.label);
      })
    )
  );

  // Brief yield so browser paints 88-92% cleanly before compiling shaders
  onProgress({ pct: 94, label: 'Building the circuit' });
  await new Promise((r) => setTimeout(r, 40));
}
