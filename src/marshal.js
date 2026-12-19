import * as THREE from 'three';
import { createCheckerTexture } from './textures.js';

function createDenimTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d4f7c';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle diagonal twill weave
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(10,20,40,0.08)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 1);
  }
  // Subtle faded denim highlights
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0.0, 'rgba(0,0,0,0.16)');
  g.addColorStop(0.35, 'rgba(150,190,235,0.10)');
  g.addColorStop(0.65, 'rgba(150,190,235,0.10)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  // Contrast stitching seam line
  ctx.strokeStyle = 'rgba(218,175,95,0.55)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTankTopTexture(accentHex = 0xff3b30) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f6f9';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle ribbed cotton texture
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, 0, 2, 128);
  }
  const ac = `#${accentHex.toString(16).padStart(6, '0')}`;
  // Sporty racing trim band
  ctx.fillStyle = ac;
  ctx.fillRect(0, 108, 128, 10);
  ctx.fillStyle = '#161b26';
  ctx.fillRect(0, 118, 128, 10);
  // Clean minimal front number stripe
  ctx.fillStyle = ac;
  ctx.font = 'italic 900 22px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('APEX', 64, 58);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Upgraded articulated 3D Female Race Starter / Flag Marshal
// Outfit: sporty sleeveless tank top, textured denim capri shorts, white sneakers, headset & shades
// Physics: spring-damped 2-segment ponytail, elastic knee-bend landing, follow-through arm swing & live wave cloth flag
export function createRaceMarshal(accentHex = 0xff3b30) {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b692, roughness: 0.54, metalness: 0.04 });
  const tankTex = createTankTopTexture(accentHex);
  const tankMat = new THREE.MeshStandardMaterial({ map: tankTex, roughness: 0.72, metalness: 0.04 });
  const accentMat = new THREE.MeshPhysicalMaterial({ color: accentHex, roughness: 0.34, metalness: 0.14, clearcoat: 0.4 });
  const denimTex = createDenimTexture();
  const denimMat = new THREE.MeshStandardMaterial({ map: denimTex, roughness: 0.84, metalness: 0.04 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x567ba8, roughness: 0.86 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.42, metalness: 0.06 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181c26, roughness: 0.55, metalness: 0.2 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x332016, roughness: 0.58, metalness: 0.12 });
  const visorMat = new THREE.MeshPhysicalMaterial({ color: 0x0b1526, metalness: 0.94, roughness: 0.05, clearcoat: 1.0 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd0d7e2, metalness: 0.9, roughness: 0.22 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xc96c6b, roughness: 0.45 });

  // Elevated trackside Starter Platform with safety rail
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

  // --- LEGS (Denim Capri Shorts + Rolled Cuffs + Natural Calves + White Sneakers) ---
  const makeLeg = (xOffset) => {
    const leg = new THREE.Group();
    leg.position.set(xOffset, 0.90, 0);
    // Upper thigh in fitted denim capri
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.28, 8, 12), denimMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    // Knee-length rolled denim capri cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.088, 0.075, 12), cuffMat);
    cuff.position.y = -0.44;
    // Lower leg pivot for elastic knee-bend physics on jump landing!
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.28, 8, 12), skinMat);
    calf.position.y = -0.20;
    calf.castShadow = true;
    // Athletic ankle sock + white racing sneaker
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.07, 10), whiteMat);
    sock.position.y = -0.37;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.105, 0.27), whiteMat);
    shoe.position.set(0, -0.42, 0.055);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.03, 0.28), accentMat);
    sole.position.set(0, -0.462, 0.055);
    knee.add(calf, sock, shoe, sole);
    leg.add(thigh, cuff, knee);
    return { leg, knee };
  };
  const legL = makeLeg(-0.13);
  const legR = makeLeg(0.13);
  body.add(legL.leg, legR.leg);

  // --- HIPS (Denim Capri Waistband & Belt Loops) ---
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.195, 0.24, 16), denimMat);
  hips.position.y = 0.94;
  hips.scale.set(1.06, 1.0, 0.88);
  hips.castShadow = true;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.17, 0.055, 16), darkMat);
  belt.position.y = 1.05;
  belt.scale.set(1.06, 1.0, 0.88);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.058, 0.035), metalMat);
  buckle.position.set(0, 1.05, 0.155);
  body.add(hips, belt, buckle);

  // --- TORSO (Fitted Sleeveless Tank Top + Natural Shoulders) ---
  const torso = new THREE.Group();
  torso.position.y = 1.05;
  body.add(torso);

  // Smooth sculpted waist-to-chest profile using LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0.145, 0.00),
    new THREE.Vector2(0.138, 0.10),
    new THREE.Vector2(0.155, 0.24),
    new THREE.Vector2(0.188, 0.36),
    new THREE.Vector2(0.172, 0.44),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
  const tank = new THREE.Mesh(torsoGeo, tankMat);
  tank.scale.set(1.06, 1.0, 0.78);
  tank.castShadow = true;
  torso.add(tank);

  // Bare collarbone / upper shoulders
  const upperChest = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.165, 0.11, 16), skinMat);
  upperChest.position.y = 0.47;
  upperChest.scale.set(1.18, 1.0, 0.78);
  torso.add(upperChest);

  // Tank-top shoulder straps
  const strapGeo = new THREE.BoxGeometry(0.036, 0.12, 0.14);
  const stL = new THREE.Mesh(strapGeo, whiteMat);
  stL.position.set(-0.11, 0.47, 0);
  const stR = stL.clone();
  stR.position.x = 0.11;
  torso.add(stL, stR);

  // --- HEAD, FACE, SUNGLASSES, HEADSET & 2-SEGMENT SPRING PONYTAIL ---
  const head = new THREE.Group();
  head.position.set(0, 0.54, 0);
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.12, 12), skinMat);
  neck.position.y = 0.03;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), skinMat);
  skull.position.y = 0.19;
  skull.scale.set(0.90, 1.06, 0.94);
  skull.castShadow = true;
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 10, Math.PI), lipMat);
  smile.position.set(0, 0.128, 0.142);
  smile.rotation.z = Math.PI;
  head.add(neck, skull, smile);

  // Hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.position.set(0, 0.205, -0.014);
  hairCap.scale.set(0.95, 1.03, 1.0);
  head.add(hairCap);

  // 2-segment physics-driven swaying ponytail!
  const hairRoot = new THREE.Group();
  hairRoot.position.set(0, 0.265, -0.145);
  const scrunchie = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.018, 8, 12), accentMat);
  scrunchie.rotation.x = Math.PI / 2;
  const hairUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.18, 6, 10), hairMat);
  hairUpper.position.set(0, -0.10, -0.045);
  hairUpper.rotation.x = 0.32;
  hairRoot.add(scrunchie, hairUpper);

  const hairTipPivot = new THREE.Group();
  hairTipPivot.position.set(0, -0.22, -0.09);
  const hairLower = new THREE.Mesh(new THREE.CapsuleGeometry(0.050, 0.18, 6, 10), hairMat);
  hairLower.position.set(0, -0.10, -0.02);
  hairLower.rotation.x = 0.18;
  hairTipPivot.add(hairLower);
  hairRoot.add(hairTipPivot);
  head.add(hairRoot);

  // Stylish sporty visor sunglasses & headset
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.068, 0.075), visorMat);
  visor.position.set(0, 0.205, 0.12);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.015, 6, 16, Math.PI), darkMat);
  band.position.y = 0.20;
  const cupGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.036, 12);
  cupGeo.rotateZ(Math.PI / 2);
  const cupL = new THREE.Mesh(cupGeo, accentMat); cupL.position.set(-0.162, 0.185, 0);
  const cupR = cupL.clone(); cupR.position.x = 0.162;
  const mic = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.13), darkMat);
  mic.position.set(-0.115, 0.125, 0.11);
  mic.rotation.y = 0.44;
  head.add(visor, band, cupL, cupR, mic);

  // --- ARTICULATED ARMS (Shoulder + Elbow + Hand/Wrist) ---
  const makeArm = (sideSign, holdingFlag = false) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * 0.225, 0.43, 0);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), skinMat);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.050, 0.22, 6, 10), skinMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.21, 6, 10), skinMat);
    fore.position.y = -0.13;
    fore.castShadow = true;
    const bandAcc = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.04, 10), accentMat);
    bandAcc.position.y = -0.22;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), holdingFlag ? darkMat : skinMat);
    hand.position.y = -0.27;
    elbow.add(fore, bandAcc, hand);
    shoulder.add(deltoid, upper, elbow);
    return { shoulder, elbow, hand };
  };
  const armL = makeArm(-1, false);
  const armR = makeArm(1, true);
  torso.add(armL.shoulder, armR.shoulder);

  // Checkered Flag Pole & Live Multi-Harmonic Cloth Flag!
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, -0.27, 0.03);
  armR.elbow.add(flagPivot);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.031, 2.38, 8), metalMat);
  pole.position.y = 1.06;
  pole.rotation.x = 0.08;
  flagPivot.add(pole);

  const checkerTex = createCheckerTexture();
  checkerTex.wrapS = THREE.RepeatWrapping;
  checkerTex.wrapT = THREE.RepeatWrapping;
  checkerTex.repeat.set(1, 2);

  const flagGeo = new THREE.PlaneGeometry(1.78, 1.16, 14, 7);
  flagGeo.translate(0.89, 0, 0);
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
      roughness: 0.62,
      metalness: 0.05,
    })
  );
  flagMesh.position.set(0.02, 1.66, 0.13);
  flagMesh.castShadow = true;
  flagPivot.add(flagMesh);

  root.scale.setScalar(1.42);

  // Secondary spring-physics state (natural hair inertia, body bounce, flag whip!)
  let animTime = 0;
  let hairAngleZ = 0, hairVelZ = 0;
  let hairAngleX = 0, hairVelX = 0;
  let prevBodyY = 0.72;
  let prevArmRZ = -0.25;
  let prevFlagSpeed = 7.5;

  function update(dt, state = 'menu', countdownTimer = 0, isWin = false) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    animTime += safeDt;
    const t = animTime;

    let armRX = -0.35, armRZ = -0.25, elbowRX = -0.45;
    let armLX = 0.08, armLZ = 0.24, elbowLX = -0.32;
    let bodyY = 0.72 + Math.sin(t * 2.5) * 0.014;
    let torsoLean = Math.sin(t * 1.25) * 0.025;
    let torsoTwist = Math.sin(t * 1.1) * 0.04;
    let kneeBend = 0;
    let flagSpeed = 7.5;
    let flagAmp = 0.14;

    if (state === 'countdown') {
      if (countdownTimer > 0.35) {
        armRX = -2.62 + Math.sin(t * 7.5) * 0.14;
        armRZ = -0.32 + Math.sin(t * 5.8) * 0.18;
        elbowRX = -0.25;
        armLZ = 0.42;
        elbowLX = -0.65;
        torsoLean = -0.05;
        flagSpeed = 12;
        flagAmp = 0.22;
      } else {
        // Dramatic downward GO slash!
        armRX = -0.42;
        armRZ = -0.52;
        elbowRX = -0.3;
        torsoLean = 0.18;
        kneeBend = 0.18;
        flagSpeed = 18;
        flagAmp = 0.32;
      }
    } else if (state === 'racing') {
      armRX = -1.2 + Math.sin(t * 5.0) * 0.2;
      armRZ = -0.38 + Math.sin(t * 4.2) * 0.24;
      elbowRX = -0.55 + Math.sin(t * 5.0) * 0.15;
      armLZ = 0.26;
      flagSpeed = 10;
      flagAmp = 0.18;
    } else if (state === 'finished') {
      const wave = Math.sin(t * 10.5);
      armRX = -2.52 + wave * 0.26;
      armRZ = -0.28 + Math.cos(t * 10.5) * 0.56;
      elbowRX = -0.22 + Math.sin(t * 10.5) * 0.18;
      armLX = isWin ? -2.42 + Math.sin(t * 8.8) * 0.28 : -0.35;
      armLZ = isWin ? 0.54 + Math.cos(t * 8.8) * 0.30 : 0.42;
      elbowLX = isWin ? -0.35 : -0.55;
      if (isWin) {
        const hop = Math.sin(t * 6.4);
        bodyY = 0.72 + Math.max(0, hop) * 0.38;
        // Elastic knee bend right at landing!
        kneeBend = hop < 0 ? -hop * 0.42 : 0.05;
        torsoLean = hop * 0.07;
        torsoTwist = Math.cos(t * 3.2) * 0.12;
      } else {
        bodyY = 0.72 + Math.sin(t * 3.8) * 0.03;
      }
      flagSpeed = 16;
      flagAmp = 0.29;
    }

    const bodyVy = (bodyY - prevBodyY) / safeDt;
    const armVz = (armRZ - prevArmRZ) / safeDt;
    prevBodyY = bodyY;
    prevArmRZ = armRZ;

    // Smooth exponential damping on joints for natural organic motion
    const damp = (rate) => 1 - Math.exp(-rate * safeDt);
    body.position.y = THREE.MathUtils.lerp(body.position.y, bodyY, damp(18));
    torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, torsoLean, damp(10));
    torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, torsoTwist, damp(8));

    armR.shoulder.rotation.x = THREE.MathUtils.lerp(armR.shoulder.rotation.x, armRX, damp(13));
    armR.shoulder.rotation.z = THREE.MathUtils.lerp(armR.shoulder.rotation.z, armRZ, damp(13));
    armR.elbow.rotation.x = THREE.MathUtils.lerp(armR.elbow.rotation.x, elbowRX, damp(13));

    armL.shoulder.rotation.x = THREE.MathUtils.lerp(armL.shoulder.rotation.x, armLX, damp(11));
    armL.shoulder.rotation.z = THREE.MathUtils.lerp(armL.shoulder.rotation.z, armLZ, damp(11));
    armL.elbow.rotation.x = THREE.MathUtils.lerp(armL.elbow.rotation.x, elbowLX, damp(11));

    // Elastic knee bend & hip drop during jump landing
    legL.leg.rotation.x = THREE.MathUtils.lerp(legL.leg.rotation.x, -kneeBend * 0.55, damp(14));
    legL.knee.rotation.x = THREE.MathUtils.lerp(legL.knee.rotation.x, kneeBend, damp(14));
    legR.leg.rotation.x = THREE.MathUtils.lerp(legR.leg.rotation.x, -kneeBend * 0.55, damp(14));
    legR.knee.rotation.x = THREE.MathUtils.lerp(legR.knee.rotation.x, kneeBend, damp(14));

    head.rotation.y = Math.sin(t * 1.55) * 0.14;
    head.rotation.x = -torsoLean * 0.4;

    // REAL 2nd-order damped spring pendulum physics on ponytail (reacts to wind, jump & arm motion!)
    const windZ = Math.sin(t * 2.8) * 0.08 + armVz * 0.06;
    const windX = 0.08 + Math.cos(t * 2.1) * 0.05 - bodyVy * 0.12;
    const kSpring = 46;
    const cDamp = 6.2;
    hairVelZ += ((windZ - hairAngleZ) * kSpring - hairVelZ * cDamp) * safeDt;
    hairVelX += ((windX - hairAngleX) * kSpring - hairVelX * cDamp) * safeDt;
    hairAngleZ += hairVelZ * safeDt;
    hairAngleX += hairVelX * safeDt;
    hairRoot.rotation.z = THREE.MathUtils.clamp(hairAngleZ, -0.55, 0.55);
    hairRoot.rotation.x = THREE.MathUtils.clamp(hairAngleX, -0.45, 0.55);
    hairTipPivot.rotation.z = THREE.MathUtils.clamp(hairAngleZ * 0.85, -0.55, 0.55);
    hairTipPivot.rotation.x = THREE.MathUtils.clamp(hairAngleX * 0.75, -0.38, 0.48);

    // Smooth blended multi-harmonic cloth physics on the checkered flag
    prevFlagSpeed = THREE.MathUtils.lerp(prevFlagSpeed, flagSpeed, damp(8));
    const pos = flagGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const fx = flagBaseX[i];
      const fy = flagBaseY[i];
      const pin = fx / 1.78;
      const primary = Math.sin(fx * 4.4 - t * prevFlagSpeed + fy * 1.1) * flagAmp;
      const flutter = Math.sin(fx * 9.2 - t * (prevFlagSpeed * 1.8) - fy * 2.0) * (flagAmp * 0.25);
      pos.setZ(i, (primary + flutter) * pin);
      pos.setY(i, fy - Math.sin(t * 2.8 + fx) * 0.06 * pin * pin);
    }
    pos.needsUpdate = true;
    flagGeo.computeVertexNormals();
  }

  return { root, update };
}
