import * as THREE from 'three';
import { createCheckerTexture } from './textures.js';

// Articulated 3D Female Race Starter / Flag Marshal in a sporty crimson/white motorsport outfit
export function createRaceMarshal(accentHex = 0xff3b30) {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8bc9b, roughness: 0.58, metalness: 0.04 });
  const suitMain = new THREE.MeshPhysicalMaterial({ color: accentHex, roughness: 0.34, metalness: 0.12, clearcoat: 0.45 });
  const suitWhite = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.38, metalness: 0.08 });
  const suitDark = new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.52, metalness: 0.25 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x2b1b12, roughness: 0.62, metalness: 0.1 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1526, metalness: 0.94, roughness: 0.06, clearcoat: 1.0 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd0d7e2, metalness: 0.9, roughness: 0.22 });

  // Elevated trackside Starter Platform with safety rail edge (keeps marshal safely clear of cars)
  const standMat = new THREE.MeshStandardMaterial({ color: 0x1e2433, roughness: 0.55, metalness: 0.45 });
  const standTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.72, 2.6), standMat);
  standTop.position.y = 0.36;
  standTop.castShadow = true;
  standTop.receiveShadow = true;
  root.add(standTop);

  const standStripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.66, 0.12, 2.66),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  standStripe.position.y = 0.68;
  root.add(standStripe);

  // Subtle corner stanchion rail behind her
  const railPostGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.0, 6);
  for (const [px, pz] of [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15]]) {
    const p = new THREE.Mesh(railPostGeo, metalMat);
    p.position.set(px, 1.22, pz);
    root.add(p);
  }
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.06, 0.06), metalMat);
  backRail.position.set(0, 1.7, -1.15);
  const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.35), metalMat);
  sideRail.position.set(-1.15, 1.7, 0);
  root.add(backRail, sideRail);

  // Character body pivot standing on top of platform (y = 0.72)
  const body = new THREE.Group();
  body.position.y = 0.72;
  root.add(body);

  // --- LEGS & WHITE RACING SNEAKERS ---
  const makeLeg = (xOffset) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.88, 0);
    // Thigh
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 6, 10), suitDark);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    // Knee white racing stripe patch
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.06), suitWhite);
    knee.position.set(0, -0.44, 0.085);
    // Calf
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 6, 10), suitDark);
    calf.position.y = -0.62;
    calf.castShadow = true;
    // Sporty white racing sneaker + crimson sole stripe
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.28), suitWhite);
    shoe.position.set(0, -0.82, 0.06);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.032, 0.29), suitMain);
    sole.position.set(0, -0.865, 0.06);
    leg.add(thigh, knee, calf, shoe, sole);
    return leg;
  };
  const legL = makeLeg(-0.14);
  const legR = makeLeg(0.14);
  body.add(legL, legR);

  // --- TORSO (Tailored Sporty Motorsport Jacket & Belt) ---
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.22, 12), suitDark);
  hips.position.y = 0.94;
  hips.castShadow = true;
  body.add(hips);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.06, 12), suitMain);
  belt.position.y = 1.04;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), metalMat);
  buckle.position.set(0, 1.04, 0.18);
  body.add(belt, buckle);

  const torso = new THREE.Group();
  torso.position.y = 1.05;
  body.add(torso);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.165, 0.44, 12), suitMain);
  chest.position.y = 0.24;
  chest.castShadow = true;
  torso.add(chest);

  // Crisp white motorsport V-panel & front racing zipper
  const panelL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.38, 0.06), suitWhite);
  panelL.position.set(-0.085, 0.25, 0.165);
  panelL.rotation.z = -0.14;
  const panelR = panelL.clone();
  panelR.position.x = 0.085;
  panelR.rotation.z = 0.14;
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.42, 0.04), metalMat);
  zip.position.set(0, 0.24, 0.188);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.08, 10), suitDark);
  collar.position.y = 0.48;
  torso.add(panelL, panelR, zip, collar);

  // --- HEAD, PONYTAIL, PIT-CREW HEADSET & SPORTY SUNGLASSES ---
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.068, 0.12, 10), skinMat);
  neck.position.y = 0.02;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), skinMat);
  skull.position.y = 0.18;
  skull.scale.set(0.92, 1.05, 0.96);
  skull.castShadow = true;
  head.add(neck, skull);

  // Hair cap + dynamic swaying high ponytail!
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.position.set(0, 0.195, -0.015);
  hairCap.scale.set(0.95, 1.02, 1.0);
  head.add(hairCap);

  const ponytail = new THREE.Group();
  ponytail.position.set(0, 0.26, -0.15);
  const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 6, 10), hairMat);
  tailMesh.position.set(0, -0.14, -0.06);
  tailMesh.rotation.x = 0.35;
  const scrunchie = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 10), suitMain);
  scrunchie.rotation.x = Math.PI / 2;
  ponytail.add(scrunchie, tailMesh);
  head.add(ponytail);

  // Sleek racing visor sunglasses
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.072, 0.08), visorMat);
  visor.position.set(0, 0.20, 0.125);
  head.add(visor);

  // Pit-crew communications headset + boom mic
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.016, 6, 16, Math.PI), suitDark);
  band.position.y = 0.20;
  const cupGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10);
  cupGeo.rotateZ(Math.PI / 2);
  const cupL = new THREE.Mesh(cupGeo, suitMain); cupL.position.set(-0.168, 0.18, 0);
  const cupR = cupL.clone(); cupR.position.x = 0.168;
  const mic = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.14), suitDark);
  mic.position.set(-0.12, 0.12, 0.11);
  mic.rotation.y = 0.45;
  head.add(band, cupL, cupR, mic);

  // --- LEFT ARM (athletic hand-on-hip / cheering fist pump!) ---
  const armL = new THREE.Group();
  armL.position.set(-0.24, 0.41, 0);
  const upperL = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.22, 6, 10), suitMain);
  upperL.position.y = -0.15;
  upperL.castShadow = true;
  const forearmL = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.22, 6, 10), suitWhite);
  forearmL.position.set(0, -0.38, 0.05);
  forearmL.rotation.x = -0.25;
  const gloveL = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), suitDark);
  gloveL.position.set(0, -0.52, 0.09);
  armL.add(upperL, forearmL, gloveL);
  torso.add(armL);

  // --- RIGHT ARM (holding the large animated Checkered Flag!) ---
  const armR = new THREE.Group();
  armR.position.set(0.24, 0.41, 0);
  const upperR = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.22, 6, 10), suitMain);
  upperR.position.y = -0.15;
  upperR.castShadow = true;
  const forearmR = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.22, 6, 10), suitWhite);
  forearmR.position.set(0, -0.38, 0.06);
  forearmR.rotation.x = -0.35;
  const gloveR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), suitDark);
  gloveR.position.set(0, -0.52, 0.12);
  armR.add(upperR, forearmR, gloveR);

  // Checkered Flag Pole & Rippling Cloth Geometry!
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, -0.52, 0.14);
  armR.add(flagPivot);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 2.35, 8), metalMat);
  pole.position.y = 1.05;
  pole.rotation.x = 0.08;
  flagPivot.add(pole);

  const checkerTex = createCheckerTexture();
  checkerTex.wrapS = THREE.RepeatWrapping;
  checkerTex.wrapT = THREE.RepeatWrapping;
  checkerTex.repeat.set(1, 2);

  const flagGeo = new THREE.PlaneGeometry(1.75, 1.15, 12, 6);
  flagGeo.translate(0.875, 0, 0); // anchor left edge straight on the flagpole
  const flagBaseX = new Float32Array(flagGeo.attributes.position.count);
  const flagBaseY = new Float32Array(flagGeo.attributes.position.count);
  for (let i = 0; i < flagGeo.attributes.position.count; i++) {
    flagBaseX[i] = flagGeo.attributes.position.getX(i);
    flagBaseY[i] = flagGeo.attributes.position.getY(i);
  }
  const flagMesh = new THREE.Mesh(
    flagGeo,
    new THREE.MeshStandardMaterial({
      map: checkerTex,
      side: THREE.DoubleSide,
      roughness: 0.65,
      metalness: 0.05,
    })
  );
  flagMesh.position.set(0.02, 1.66, 0.13);
  flagMesh.castShadow = true;
  flagPivot.add(flagMesh);

  torso.add(armR);

  // Scale marshal to crisp realistic trackside presence (easily visible on start & finish!)
  root.scale.setScalar(1.42);

  // Animation updater synchronized to live game state!
  let animTime = 0;
  function update(dt, state = 'menu', countdownTimer = 0, isWin = false) {
    animTime += dt;
    const t = animTime;

    let armRX = -0.35;
    let armRZ = -0.25;
    let armLX = 0.1;
    let armLZ = 0.25;
    let bodyY = 0.72 + Math.sin(t * 2.4) * 0.015;
    let torsoLean = 0;
    let flagSpeed = 7.5;
    let flagAmp = 0.14;

    if (state === 'countdown') {
      // Raise the checkered flag high overhead building anticipation -> sharp slash on GO!
      if (countdownTimer > 0.35) {
        armRX = -2.65 + Math.sin(t * 8) * 0.14;
        armRZ = -0.35 + Math.sin(t * 6) * 0.18;
        armLZ = 0.55;
        torsoLean = -0.06;
        flagSpeed = 12;
        flagAmp = 0.22;
      } else {
        // Dramatic downward race-start flag drop!
        armRX = -0.45;
        armRZ = -0.55;
        torsoLean = 0.18;
        flagSpeed = 16;
        flagAmp = 0.28;
      }
    } else if (state === 'racing') {
      // Alert marshal waving side-to-side smoothly near start/finish
      armRX = -1.25 + Math.sin(t * 5.2) * 0.22;
      armRZ = -0.42 + Math.sin(t * 4.4) * 0.26;
      armLZ = 0.28;
      flagSpeed = 10;
      flagAmp = 0.18;
    } else if (state === 'finished') {
      // Energetic checkered-flag finish wave! Full jumping celebration on 1st place!
      const wave = Math.sin(t * 10.5);
      armRX = -2.55 + wave * 0.25;
      armRZ = -0.28 + Math.cos(t * 10.5) * 0.58;
      armLX = isWin ? -2.45 + Math.sin(t * 9) * 0.25 : -0.4;
      armLZ = isWin ? 0.55 + Math.cos(t * 9) * 0.3 : 0.45;
      bodyY = 0.72 + (isWin ? Math.abs(Math.sin(t * 6.5)) * 0.38 : Math.sin(t * 4) * 0.03);
      torsoLean = isWin ? Math.sin(t * 6.5) * 0.06 : 0;
      flagSpeed = 15;
      flagAmp = 0.28;
    }

    body.position.y = bodyY;
    torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, torsoLean, Math.min(1, dt * 10));
    armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, armRX, Math.min(1, dt * 12));
    armR.rotation.z = THREE.MathUtils.lerp(armR.rotation.z, armRZ, Math.min(1, dt * 12));
    armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, armLX, Math.min(1, dt * 10));
    armL.rotation.z = THREE.MathUtils.lerp(armL.rotation.z, armLZ, Math.min(1, dt * 10));
    ponytail.rotation.z = Math.sin(t * (state === 'finished' ? 9 : 3.2)) * (state === 'finished' ? 0.32 : 0.08);
    head.rotation.y = Math.sin(t * 1.6) * 0.14;

    // Live rippling cloth wave on the checkered flag
    const pos = flagGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const fx = flagBaseX[i];
      const fy = flagBaseY[i];
      const pin = fx / 1.75; // 0 at pole -> 1 at fluttering tip
      const z = Math.sin(fx * 4.2 - t * flagSpeed + fy * 1.2) * flagAmp * pin;
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;
    flagGeo.computeVertexNormals();
  }

  return { root, update };
}
