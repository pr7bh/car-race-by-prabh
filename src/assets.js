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

export function preloadCarModel(carId) {
  if (cache.cars[carId]) return Promise.resolve(cache.cars[carId]);
  if (cache.carPromises[carId]) return cache.carPromises[carId];
  const url = CAR_GLB_URLS[carId] || CAR_GLB_URLS.viper;
  cache.carPromises[carId] = new Promise((resolve) => {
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

export function preloadFerrari() {
  return preloadCarModel('viper');
}

export function getFerrariTemplate() {
  return getCarTemplate('viper');
}

export function preloadMarshal() {
  if (cache.marshal) return Promise.resolve(cache.marshal);
  if (cache.marshalPromise) return cache.marshalPromise;
  cache.marshalPromise = new Promise((resolve) => {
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
  return new Promise((resolve) => {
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
}

function loadTex(url, isColor, repeatX = 1, repeatY = 1, aniso = 12) {
  const t = texLoader.load(url);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = aniso;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function getPBRSet(name, repeatX = 1, repeatY = 1) {
  const key = `${name}_${repeatX}_${repeatY}`;
  if (cache.pbr[key]) return cache.pbr[key];
  const base = `/textures/${name}`;
  const set = {
    map: loadTex(`${base}_diff.jpg`, true, repeatX, repeatY, 16),
    normalMap: loadTex(`${base}_nor.jpg`, false, repeatX, repeatY, 12),
    roughnessMap: loadTex(`${base}_rough.jpg`, false, repeatX, repeatY, 8),
  };
  cache.pbr[key] = set;
  return set;
}
