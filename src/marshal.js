import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { preloadMarshal } from './assets.js';
import { createCheckerTexture } from './textures.js';

// Real rigged, textured humanoid female Race Starter Flag Marshal (Mixamo Michelle GLB)
// Stands on elevated Start/Finish platform, waves a live rippling checkered cloth flag,
// drops the flag sharply on GO!, and plays real mocap victory dance on 1st-place win!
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

  // Subtle overhead warm trackside spotlight illuminating her realistically (great on Neon Harbor!)
  const rimLight = new THREE.PointLight(0xfff4e6, 12, 18, 1.4);
  rimLight.position.set(0.6, 5.2, 2.2);
  root.add(rimLight);

  // Live rippling checkered flag group (attached directly to her real right hand once GLB loads)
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
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 2.85, 8), metalMat);
  pole.position.y = 1.25;
  flagGroup.add(pole);

  const flagMesh = new THREE.Mesh(
    flagGeo,
    new THREE.MeshStandardMaterial({
      map: checkerTex,
      side: THREE.DoubleSide,
      roughness: 0.6,
      metalness: 0.05,
    })
  );
  flagMesh.position.set(0.02, 1.96, 0);
  flagMesh.castShadow = true;
  flagGroup.add(flagMesh);

  // Stand-alone flag position before GLB streams in (replaced into her hand immediately)
  flagGroup.position.set(0.5, 1.4, 0.2);
  root.add(flagGroup);

  let mixer = null;
  let danceAction = null;
  let charObj = null;
  let rightHandBone = null;
  let handOffsetAttached = false;
  let ready = false;
  let animTime = 0;
  let prevFlagSpeed = 8;

  // World-space anchor follower for flag (keeps pole upright & properly scaled regardless of Mixamo cm bone scale!)
  const handWorldPos = new THREE.Vector3();
  const localHandPos = new THREE.Vector3();

  // Stream in the real textured, rigged human female GLB model
  preloadMarshal().then((gltf) => {
    if (!gltf) return;
    charObj = SkeletonUtils.clone(gltf.scene);

    // Measure exact height and normalize cleanly to 2.95 world units tall (clearly visible on start/finish!)
    charObj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(charObj);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = 2.95 / Math.max(0.01, size.y);
    charObj.scale.setScalar(scale);

    // Ground her sneakers right onto the top surface of the platform (y = 0.85)
    charObj.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(charObj);
    charObj.position.y += 0.85 - box2.min.y;

    charObj.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          child.material.envMapIntensity = 1.15;
          child.material.roughness = Math.min(0.85, Math.max(0.32, child.material.roughness ?? 0.55));
        }
      }
      if (child.isBone && child.name === 'mixamorig:RightHand') {
        rightHandBone = child;
      }
    });

    root.add(charObj);

    // Play the real full-body Mixamo mocap animation via AnimationMixer!
    if (gltf.animations && gltf.animations.length) {
      mixer = new THREE.AnimationMixer(charObj);
      const sambaClip = gltf.animations.find((a) => a.name.toLowerCase().includes('samba')) || gltf.animations[0];
      danceAction = mixer.clipAction(sambaClip);
      danceAction.setLoop(THREE.LoopRepeat, Infinity);
      danceAction.play();
    }

    handOffsetAttached = true;
    ready = true;
  });

  function update(dt, state = 'menu', countdownTimer = 0, isWin = false) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    animTime += safeDt;
    const t = animTime;

    let flagSpeed = 8.5;
    let flagAmp = 0.16;
    let flagRotX = 0.1;
    let flagRotZ = -0.18;
    let mixerSpeed = 0.55;

    if (state === 'countdown') {
      if (countdownTimer > 0.35) {
        // Energetic anticipation pose & high waving checkered flag
        mixerSpeed = 0.7;
        flagRotX = -0.25 + Math.sin(t * 7) * 0.12;
        flagRotZ = -0.35 + Math.cos(t * 6.5) * 0.25;
        flagSpeed = 12;
        flagAmp = 0.24;
      } else {
        // Dramatic sharp GO! flag-drop slash
        mixerSpeed = 1.0;
        flagRotX = 0.85;
        flagRotZ = -0.62;
        flagSpeed = 18;
        flagAmp = 0.34;
      }
    } else if (state === 'racing') {
      mixerSpeed = 0.6;
      flagRotX = 0.18 + Math.sin(t * 4.5) * 0.12;
      flagRotZ = -0.22 + Math.cos(t * 4.5) * 0.2;
      flagSpeed = 10;
      flagAmp = 0.18;
    } else if (state === 'finished') {
      // Full-speed real mocap celebration dance + vigorous checkered flag wave!
      mixerSpeed = isWin ? 1.28 : 0.9;
      flagRotX = -0.15 + Math.sin(t * 9.5) * 0.28;
      flagRotZ = -0.2 + Math.cos(t * 9.5) * 0.45;
      flagSpeed = 16;
      flagAmp = 0.30;
    }

    if (mixer) {
      mixer.timeScale = mixerSpeed;
      mixer.update(safeDt);
    }

    // Track her real Mixamo right-hand bone position smoothly in root-local coordinates
    const damp = (rate) => 1 - Math.exp(-rate * safeDt);
    if (ready && rightHandBone && handOffsetAttached) {
      root.updateMatrixWorld(true);
      rightHandBone.getWorldPosition(handWorldPos);
      localHandPos.copy(handWorldPos);
      root.worldToLocal(localHandPos);
      flagGroup.position.lerp(localHandPos, damp(24));
    }

    flagGroup.rotation.x = THREE.MathUtils.lerp(flagGroup.rotation.x, flagRotX, damp(12));
    flagGroup.rotation.z = THREE.MathUtils.lerp(flagGroup.rotation.z, flagRotZ, damp(12));

    // Smooth blended multi-harmonic cloth wave on the checkered flag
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
    flagGeo.computeVertexNormals();
  }

  return { root, update };
}
