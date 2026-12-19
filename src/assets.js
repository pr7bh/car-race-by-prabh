import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';

const texLoader = new THREE.TextureLoader();
const rgbeLoader = new RGBELoader();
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

export function loadHDRI(themeId) {
  if (cache.hdri[themeId]) return Promise.resolve(cache.hdri[themeId]);
  const map = {
    suncoast: '/hdri/suncoast.hdr',
    alpine: '/hdri/alpine.hdr',
    neon: '/hdri/night.hdr',
    tokyo: '/hdri/night.hdr',
  };
  const url = map[themeId] || map.suncoast;
  const raw = new Promise((resolve) => {
    rgbeLoader.load(
      url,
      (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        cache.hdri[themeId] = tex;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
  return withTimeout(raw, 10000, null);
}

function loadTexAsync(url, isColor, repeatX = 1, repeatY = 1, aniso = MAX_ANISO) {
  return new Promise((resolve) => {
    const t = texLoader.load(
      url,
      () => resolve(t),
      undefined,
      () => resolve(t)
    );
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = Math.min(aniso, MAX_ANISO);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  });
}

function loadTex(url, isColor, repeatX = 1, repeatY = 1, aniso = MAX_ANISO) {
  const t = texLoader.load(url);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = Math.min(aniso, MAX_ANISO);
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function getPBRSet(name, repeatX = 1, repeatY = 1) {
  const key = `${name}_${repeatX}_${repeatY}`;
  if (cache.pbr[key]) return cache.pbr[key];
  const base = `/textures/${name}`;
  const set = {
    map: loadTex(`${base}_diff.jpg`, true, repeatX, repeatY, MAX_ANISO),
    normalMap: loadTex(`${base}_nor.jpg`, false, repeatX, repeatY, MAX_ANISO),
    roughnessMap: loadTex(`${base}_rough.jpg`, false, repeatX, repeatY, Math.max(2, MAX_ANISO >> 1)),
  };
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
    { label: 'ASPHALT PBR MAPS', detail: 'Loading road textures...', run: () => withTimeout(Promise.all([loadTexAsync('/textures/asphalt_diff.jpg', true), loadTexAsync('/textures/asphalt_nor.jpg', false), loadTexAsync('/textures/asphalt_rough.jpg', false)]), 8000) },
    { label: 'TERRAIN PBR MAPS', detail: 'Loading grass & bark textures...', run: () => withTimeout(Promise.all([loadTexAsync('/textures/grass_diff.jpg', true), loadTexAsync('/textures/grass_nor.jpg', false), loadTexAsync('/textures/bark_diff.jpg', true)]), 8000) },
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
