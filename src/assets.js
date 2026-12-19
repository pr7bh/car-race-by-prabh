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
  ferrari: null,
  ferrariPromise: null,
  marshal: null,
  marshalPromise: null,
  hdri: {},
  pbr: {},
};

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

export function preloadFerrari() {
  if (cache.ferrari) return Promise.resolve(cache.ferrari);
  if (cache.ferrariPromise) return cache.ferrariPromise;
  cache.ferrariPromise = new Promise((resolve) => {
    gltfLoader.load(
      '/models/ferrari.glb',
      (gltf) => {
        cache.ferrari = gltf.scene;
        resolve(gltf.scene);
      },
      undefined,
      (err) => {
        console.warn('Ferrari GLB fallback to procedural car:', err);
        resolve(null);
      }
    );
  });
  return cache.ferrariPromise;
}

export function getFerrariTemplate() {
  return cache.ferrari;
}

export function loadHDRI(themeId) {
  if (cache.hdri[themeId]) return Promise.resolve(cache.hdri[themeId]);
  const map = {
    suncoast: '/hdri/suncoast.hdr',
    alpine: '/hdri/alpine.hdr',
    neon: '/hdri/night.hdr',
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
