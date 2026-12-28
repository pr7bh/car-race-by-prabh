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
  carPromises: {},
  marshal: null,
  marshalPromise: null,
  hdri: {},
  hdriPromises: {},
  pbr: {},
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

export function preloadCarModel(carId) {
  if (cache.cars[carId]) return Promise.resolve(cache.cars[carId]);
  if (cache.carPromises[carId]) return cache.carPromises[carId];
  const url = CAR_GLB_URLS[carId] || CAR_GLB_URLS.viper;
  const raw = new Promise((resolve) => {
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
  cache.carPromises[carId] = withTimeout(raw, 12000, null);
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

export function preloadMarshal() {
  if (cache.marshal) return Promise.resolve(cache.marshal);
  if (cache.marshalPromise) return cache.marshalPromise;
  const raw = new Promise((resolve) => {
    gltfLoader.load(
      '/models/marshal.glb',
      (gltf) => {
        cache.marshal = gltf;
        resolve(gltf);
      },
      undefined,
      (err) => {
        console.warn('Marshal GLB load failed:', err);
        resolve(null);
      }
    );
  });
  cache.marshalPromise = withTimeout(raw, 12000, null);
  return cache.marshalPromise;
}

const HDRI_URLS = {
  suncoast: '/hdri/suncoast.hdr',
  alpine: '/hdri/alpine.hdr',
  neon: '/hdri/night.hdr',
  tokyo: '/hdri/night.hdr',
};

// Tracks sharing a sky share one HDRI
export function getHDRIUrl(themeId) {
  return HDRI_URLS[themeId] || HDRI_URLS.suncoast;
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

function loadTex(url, isColor, repeatX, repeatY, aniso, onDone) {
  const t = texLoader.load(url, onDone, undefined, onDone);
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
  const load = (slot, suffix, isColor, aniso) => new Promise((resolve) => {
    set[slot] = loadTex(`${base}_${suffix}.jpg`, isColor, repeatX, repeatY, aniso, resolve);
  });
  set.ready = Promise.all([
    load('map', 'diff', true, MAX_ANISO),
    load('normalMap', 'nor', false, MAX_ANISO),
    load('roughnessMap', 'rough', false, Math.max(2, MAX_ANISO >> 1)),
  ]);
  cache.pbr[key] = set;
  return set;
}

// Progress-tracked preloader for smooth, stall-free startup experience
export async function preloadAllGameAssets(initialTrackId = 'suncoast', onProgress = () => {}) {
  const tasks = [
    { label: 'FERRARI 458 ITALIA', detail: 'Streaming supercar geometry...', run: () => preloadCarModel('viper') },
    { label: 'PORSCHE 911 GT', detail: 'Streaming coupe geometry...', run: () => preloadCarModel('apex911') },
    { label: 'VALKYRIE CONCEPT', detail: 'Streaming hypercar geometry...', run: () => preloadCarModel('valkyrie') },
    { label: 'RACE STARTER MARSHAL', detail: 'Preparing trackside marshal...', run: () => preloadMarshal() },
    { label: 'SUNCOAST HDRI SKY', detail: 'Loading 360° reflections...', run: () => loadHDRI(initialTrackId) },
    { label: 'ASPHALT PBR MAPS', detail: 'Loading road textures...', run: () => withTimeout(getPBRSet('asphalt', 1, 1).ready, 8000) },
    { label: 'TERRAIN PBR MAPS', detail: 'Loading grass & bark textures...', run: () => withTimeout(Promise.all([getPBRSet('grass', 38, 38).ready, getPBRSet('bark', 1, 3).ready]), 8000) },
  ];

  let completed = 0;
  const total = tasks.length + 1; // +1 reserved for scene build & shader warm-up

  const report = (label, detail) => {
    const pct = Math.min(92, Math.round((completed / total) * 100));
    onProgress({ pct, label, detail });
  };

  report('INITIALIZING GARAGE...', `0 / ${tasks.length} assets ready`);

  // Run all downloads in parallel with smooth per-completion progress reporting
  await Promise.all(
    tasks.map((task) =>
      task.run().finally(() => {
        completed += 1;
        report(task.label, `${completed} / ${tasks.length} assets ready`);
      })
    )
  );

  // Brief yield so browser paints 88-92% cleanly before compiling shaders
  onProgress({ pct: 94, label: 'BUILDING CIRCUIT...', detail: 'Generating track & compiling shaders' });
  await new Promise((r) => setTimeout(r, 40));
}
