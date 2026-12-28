import * as THREE from 'three';
import { preloadMarshal } from './assets.js';
import { createCheckerTexture } from './textures.js';

// Photorealistic Race Starter Flag Marshal displaying the optimized GLB model
// ("Blonde Woman In Jeans" by Grauwolf, CC-BY-4.0, simplified 610K -> 32K verts, 31MB -> 2.8MB)
// Stands on the elevated Start/Finish platform beside an animated rippling checkered cloth flag.
export function createRaceMarshal(accentHex = 0xff3b30) {
  const root = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd0d7e2, metalness: 0.9, roughness: 0.22 });

  // Elevated trackside Starter Platform with safety rail
  const standMat = new THREE.MeshStandardMaterial({ color: 0x1e2433, roughness: 0.55, metalness: 0.45 });
  const standTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 3.2), standMat);
  standTop.position.y = 0.425;
  standTop.castShadow = true;
  standTop.receiveShadow = true;
  root.add(standTop);

  const standStripe = new THREE.Mesh(
    new THREE.BoxGeometry(3.26, 0.14, 3.26),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  standStripe.position.y = 0.80;
  root.add(standStripe);

  const railPostGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8);
  for (const [px, pz] of [[-1.42, -1.42], [1.42, -1.42], [-1.42, 1.42]]) {
    const p = new THREE.Mesh(railPostGeo, metalMat);
    p.position.set(px, 1.4, pz);
    root.add(p);
  }
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.065, 0.065), metalMat);
  backRail.position.set(0, 1.92, -1.42);
  const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 2.88), metalMat);
  sideRail.position.set(-1.42, 1.92, 0);
  root.add(backRail, sideRail);

  // Subtle warm studio rim spotlight illuminating the character clearly on day & night circuits
  const keyLight = new THREE.PointLight(0xfff4e6, 16, 20, 1.3);
  keyLight.position.set(0.8, 5.2, 2.6);
  root.add(keyLight);

  // Animated rippling checkered cloth flag (mounted right beside her)
  const checkerTex = createCheckerTexture();
  checkerTex.wrapS = THREE.RepeatWrapping;
  checkerTex.wrapT = THREE.RepeatWrapping;
  checkerTex.repeat.set(1, 2);

  const flagGeo = new THREE.PlaneGeometry(2.15, 1.42, 14, 7);
  flagGeo.translate(1.075, 0, 0);
  const flagBaseX = new Float32Array(flagGeo.attributes.position.count);
  const flagBaseY = new Float32Array(flagGeo.attributes.position.count);
  for (let i = 0; i < flagGeo.attributes.position.count; i++) {
    flagBaseX[i] = flagGeo.attributes.position.getX(i);
    flagBaseY[i] = flagGeo.attributes.position.getY(i);
  }

  const flagGroup = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 2.95, 8), metalMat);
  pole.position.y = 1.25;
  flagGroup.add(pole);

  const flagMesh = new THREE.Mesh(
    flagGeo,
    new THREE.MeshBasicMaterial({
      map: checkerTex,
      side: THREE.DoubleSide,
    })
  );
  flagMesh.position.set(0.02, 2.02, 0);
  flagMesh.castShadow = true;
  flagGroup.add(flagMesh);
  flagGroup.position.set(0.68, 2.15, 0.25);
  root.add(flagGroup);

  let charObj = null;
  let charBaseY = 0.85;
  let animTime = 0;
  let prevFlagSpeed = 8;
  let hopY = 0;

  preloadMarshal().then((gltf) => {
    if (!gltf) return;
    charObj = gltf.scene.clone(true);

    // Measure exact world bounding box & normalize height cleanly to 2.95 units tall
    charObj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(charObj);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    const scale = 2.95 / Math.max(0.01, size.y);
    charObj.scale.setScalar(scale);

    // Center horizontally and rest feet flush on top of the podium (y = 0.85)
    charObj.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(charObj);
    box2.getCenter(center);
    charObj.position.x -= center.x;
    charObj.position.z -= center.z;
    charBaseY = charObj.position.y + (0.85 - box2.min.y);
    charObj.position.y = charBaseY;

    charObj.traverse((child) => {
      if (child.isMesh) {
        child.userData.sharedAsset = true; // GLB geometry & textures are reused by the next track
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          child.material.envMapIntensity = 0.9;
          child.material.roughness = Math.min(0.88, Math.max(0.35, child.material.roughness ?? 0.65));
        }
      }
    });

    root.add(charObj);
  });

  function update(dt, state = 'menu', countdownTimer = 0, isWin = false) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    animTime += safeDt;
    const t = animTime;

    let tHopY = 0;
    let flagSpeed = 8.0;
    let flagAmp = 0.14;
    let flagRotX = 0.08;
    let flagRotZ = -0.18;

    if (state === 'countdown') {
      if (countdownTimer > 0.35) {
        // High fluttering checkered flag building anticipation for launch
        flagRotX = -0.18 + Math.sin(t * 7.0) * 0.14;
        flagRotZ = -0.22 + Math.cos(t * 6.5) * 0.28;
        flagSpeed = 12;
        flagAmp = 0.24;
      } else {
        // Crisp downward GO! flag slash
        flagRotX = 0.95;
        flagRotZ = -0.62;
        flagSpeed = 18;
        flagAmp = 0.34;
      }
    } else if (state === 'racing') {
      flagRotX = 0.14 + Math.sin(t * 4.4) * 0.12;
      flagRotZ = -0.18 + Math.cos(t * 4.2) * 0.22;
      flagSpeed = 10;
      flagAmp = 0.18;
    } else if (state === 'finished') {
      // Energetic checkered flag wave + celebratory bounce on 1st-place win!
      const wave = Math.sin(t * 10.0);
      flagRotX = -0.10 + wave * 0.26;
      flagRotZ = -0.18 + Math.cos(t * 10.0) * 0.45;
      tHopY = isWin ? Math.abs(Math.sin(t * 6.2)) * 0.16 : 0;
      flagSpeed = 16;
      flagAmp = 0.30;
    }

    const damp = (rate) => 1 - Math.exp(-rate * safeDt);
    hopY = THREE.MathUtils.lerp(hopY, tHopY, damp(14));

    if (charObj) {
      // Gentle natural breathing sway & celebratory hop (no awkward dancing!)
      charObj.position.y = charBaseY + hopY + Math.sin(t * 2.2) * 0.012;
      charObj.rotation.y = Math.sin(t * 1.1) * 0.08;
    }

    flagGroup.position.y = 2.15 + hopY;
    flagGroup.rotation.x = THREE.MathUtils.lerp(flagGroup.rotation.x, flagRotX, damp(12));
    flagGroup.rotation.z = THREE.MathUtils.lerp(flagGroup.rotation.z, flagRotZ, damp(12));

    prevFlagSpeed = THREE.MathUtils.lerp(prevFlagSpeed, flagSpeed, damp(8));
    const pos = flagGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const fx = flagBaseX[i];
      const fy = flagBaseY[i];
      const pin = fx / 2.15;
      const primary = Math.sin(fx * 4.2 - t * prevFlagSpeed + fy * 1.1) * flagAmp;
      const flutter = Math.sin(fx * 8.8 - t * (prevFlagSpeed * 1.75) - fy * 1.8) * (flagAmp * 0.26);
      pos.setZ(i, (primary + flutter) * pin);
      pos.setY(i, fy - Math.sin(t * 2.6 + fx) * 0.06 * pin * pin);
    }
    pos.needsUpdate = true;
  }

  return { root, update };
}
