import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { preloadMarshal } from './assets.js';
import { createCheckerTexture } from './textures.js';

// Real rigged, lighter-skin female Race Starter Flag Marshal (Babylon HVGirl GLB, Mixamo skeleton)
// Uses her natural 'Idle' clip as base (NO dancing!) and smoothly drives her arm bones
// to raise/drop the checkered flag on start, wave during finish, and cheer on 1st-place win!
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

  // Subtle warm trackside rim spotlight illuminating her naturally
  const rimLight = new THREE.PointLight(0xfff4e6, 12, 18, 1.4);
  rimLight.position.set(0.6, 5.2, 2.2);
  root.add(rimLight);

  // Live rippling checkered cloth flag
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
  flagGroup.position.set(0.5, 1.4, 0.2);
  root.add(flagGroup);

  let mixer = null;
  let charObj = null;
  let charBaseY = 0.85;
  let bones = { rightArm: null, rightForeArm: null, rightHand: null, leftArm: null, leftForeArm: null, head: null };
  let ready = false;
  let animTime = 0;
  let prevFlagSpeed = 8;

  // Smoothed additive bone pose states
  const pose = { rArmX: 0, rArmZ: 0, rForeX: 0, lArmX: 0, lArmZ: 0, lForeX: 0, hopY: 0 };
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const handWorldPos = new THREE.Vector3();
  const localHandPos = new THREE.Vector3();

  preloadMarshal().then((gltf) => {
    if (!gltf) return;
    charObj = SkeletonUtils.clone(gltf.scene);

    // Normalize height cleanly to 2.95 world units tall
    charObj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(charObj);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = 2.95 / Math.max(0.01, size.y);
    charObj.scale.setScalar(scale);

    // Ground her sneakers right onto the platform top (y = 0.85)
    charObj.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(charObj);
    charBaseY = charObj.position.y + (0.85 - box2.min.y);
    charObj.position.y = charBaseY;

    charObj.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          child.material.envMapIntensity = 1.15;
          child.material.roughness = Math.min(0.85, Math.max(0.32, child.material.roughness ?? 0.55));
        }
      }
      if (child.isBone) {
        if (child.name === 'mixamorig:RightArm') bones.rightArm = child;
        else if (child.name === 'mixamorig:RightForeArm') bones.rightForeArm = child;
        else if (child.name === 'mixamorig:RightHand') bones.rightHand = child;
        else if (child.name === 'mixamorig:LeftArm') bones.leftArm = child;
        else if (child.name === 'mixamorig:LeftForeArm') bones.leftForeArm = child;
        else if (child.name === 'mixamorig:Head') bones.head = child;
      }
    });

    root.add(charObj);

    // Strictly use natural 'Idle' clip (NO Samba dancing!)
    if (gltf.animations && gltf.animations.length) {
      mixer = new THREE.AnimationMixer(charObj);
      const idleClip = gltf.animations.find((a) => a.name.toLowerCase().includes('idle')) || gltf.animations[0];
      const action = mixer.clipAction(idleClip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();
    }

    ready = true;
  });

  function applyDelta(bone, rx, ry, rz) {
    if (!bone) return;
    tmpEuler.set(rx, ry, rz, 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    bone.quaternion.multiply(tmpQuat);
  }

  function update(dt, state = 'menu', countdownTimer = 0, isWin = false) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    animTime += safeDt;
    const t = animTime;

    if (mixer) {
      mixer.update(safeDt);
    }

    // Target cheering / flag-waving poses layered cleanly atop natural Idle posture
    let tRArmX = -0.35, tRArmZ = 0.08, tRForeX = -0.45;
    let tLArmX = 0.0, tLArmZ = 0.0, tLForeX = 0.0;
    let tHopY = 0;
    let flagSpeed = 8.0, flagAmp = 0.14;
    let flagRotX = 0.12, flagRotZ = -0.15;

    if (state === 'countdown') {
      if (countdownTimer > 0.35) {
        // Anticipation: raise checkered flag high overhead!
        tRArmX = -1.65;
        tRArmZ = -0.22 + Math.sin(t * 6.5) * 0.16;
        tRForeX = -0.28;
        tLArmX = -0.55;
        tLForeX = -0.45;
        flagRotX = -0.18 + Math.sin(t * 6.5) * 0.12;
        flagRotZ = -0.28 + Math.cos(t * 6.5) * 0.24;
        flagSpeed = 12;
        flagAmp = 0.24;
      } else {
        // Dramatic GO! downward flag slash
        tRArmX = -0.25;
        tRArmZ = 0.28;
        tRForeX = -0.2;
        tLArmX = -0.25;
        flagRotX = 0.92;
        flagRotZ = -0.58;
        flagSpeed = 18;
        flagAmp = 0.34;
      }
    } else if (state === 'racing') {
      // Alert marshal gently waving cars through Start/Finish
      tRArmX = -1.05 + Math.sin(t * 4.5) * 0.14;
      tRArmZ = -0.15 + Math.cos(t * 4.2) * 0.18;
      tRForeX = -0.35;
      flagRotX = 0.16 + Math.sin(t * 4.5) * 0.12;
      flagRotZ = -0.18 + Math.cos(t * 4.2) * 0.22;
      flagSpeed = 10;
      flagAmp = 0.18;
    } else if (state === 'finished') {
      // Genuine ecstatic CHEERING (raised flag wave + left fist pump + cheerful hop — zero dancing!)
      const wave = Math.sin(t * 9.5);
      tRArmX = -1.72 + wave * 0.18;
      tRArmZ = -0.25 + Math.cos(t * 9.5) * 0.38;
      tRForeX = -0.25;
      tLArmX = isWin ? -1.62 + Math.sin(t * 8.2) * 0.28 : -0.85;
      tLArmZ = isWin ? 0.28 : 0.15;
      tLForeX = isWin ? -0.55 + Math.cos(t * 8.2) * 0.3 : -0.35;
      tHopY = isWin ? Math.abs(Math.sin(t * 6.0)) * 0.24 : 0;
      flagRotX = -0.12 + wave * 0.26;
      flagRotZ = -0.18 + Math.cos(t * 9.5) * 0.44;
      flagSpeed = 16;
      flagAmp = 0.30;
    }

    const damp = (rate) => 1 - Math.exp(-rate * safeDt);
    pose.rArmX = THREE.MathUtils.lerp(pose.rArmX, tRArmX, damp(11));
    pose.rArmZ = THREE.MathUtils.lerp(pose.rArmZ, tRArmZ, damp(11));
    pose.rForeX = THREE.MathUtils.lerp(pose.rForeX, tRForeX, damp(11));
    pose.lArmX = THREE.MathUtils.lerp(pose.lArmX, tLArmX, damp(10));
    pose.lArmZ = THREE.MathUtils.lerp(pose.lArmZ, tLArmZ, damp(10));
    pose.lForeX = THREE.MathUtils.lerp(pose.lForeX, tLForeX, damp(10));
    pose.hopY = THREE.MathUtils.lerp(pose.hopY, tHopY, damp(16));

    if (ready && charObj) {
      charObj.position.y = charBaseY + pose.hopY;
      applyDelta(bones.rightArm, pose.rArmX, 0, pose.rArmZ);
      applyDelta(bones.rightForeArm, pose.rForeX, 0, 0);
      applyDelta(bones.leftArm, pose.lArmX, 0, pose.lArmZ);
      applyDelta(bones.leftForeArm, pose.lForeX, 0, 0);
      applyDelta(bones.head, 0, Math.sin(t * 1.4) * 0.14, 0);

      // Keep checkered flag anchored cleanly to her real right hand bone
      if (bones.rightHand) {
        root.updateMatrixWorld(true);
        bones.rightHand.getWorldPosition(handWorldPos);
        localHandPos.copy(handWorldPos);
        root.worldToLocal(localHandPos);
        flagGroup.position.lerp(localHandPos, damp(24));
      }
    }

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
    flagGeo.computeVertexNormals();
  }

  return { root, update };
}
