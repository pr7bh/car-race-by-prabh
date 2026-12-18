import * as THREE from 'three';
import { createContactShadowTexture } from './textures.js';

let sharedShadowTex = null;

export const CAR_SPECS = [
  {
    id: 'viper',
    name: 'GT-R Viper',
    role: 'BALANCED',
    color: 0xe62b2b,
    stripe: 0xffffff,
    accent: 0xff3b30,
    topSpeed: 74,
    accel: 34,
    grip: 9.2,
    driftGrip: 3.1,
    handling: 2.35,
    boostPower: 25,
    stats: { spd: 86, acc: 84, grp: 86 },
  },
  {
    id: 'apex911',
    name: 'Apex 911',
    role: 'DRIFT SPEC',
    color: 0x0a74ff,
    stripe: 0x00f0ff,
    accent: 0x00d4ff,
    topSpeed: 71,
    accel: 36,
    grip: 10.1,
    driftGrip: 2.7,
    handling: 2.65,
    boostPower: 28,
    stats: { spd: 80, acc: 92, grp: 96 },
  },
  {
    id: 'valkyrie',
    name: 'Valkyrie V8',
    role: 'TOP SPEED',
    color: 0xf5a600,
    stripe: 0x151820,
    accent: 0xffc400,
    topSpeed: 79,
    accel: 32,
    grip: 8.6,
    driftGrip: 3.3,
    handling: 2.2,
    boostPower: 29,
    stats: { spd: 96, acc: 82, grp: 78 },
  },
];

export const AI_COLORS = [
  { name: 'NOVA', color: 0x18c97a, stripe: 0xffffff },
  { name: 'KAI', color: 0x8d3bff, stripe: 0x00e5ff },
  { name: 'REX', color: 0xff6b1a, stripe: 0x11151d },
];

export function createCarMesh(colorHex, stripeHex, { addHeadlightBeam = false, underglow = false } = {}) {
  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeHex,
    metalness: 0.35,
    roughness: 0.25,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x141820,
    metalness: 0.4,
    roughness: 0.52,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    metalness: 0.92,
    roughness: 0.06,
    clearcoat: 1.0,
  });

  // Soft radial contact shadow (replaces harsh rectangle!)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.85, 5.5),
    new THREE.MeshBasicMaterial({ map: sharedShadowTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.045;
  root.add(shadow);

  // Subtle underbody neon glow on night track
  if (underglow) {
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 4.1),
      new THREE.MeshBasicMaterial({
        color: stripeHex === 0x151820 ? colorHex : stripeHex,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.07;
    root.add(glow);
  }

  // Lower aerodynamic floor / side skirts
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.2, 4.6), carbonMat);
  skirt.position.set(0, 0.38, 0.02);
  skirt.castShadow = true;
  body.add(skirt);

  // Main body hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.52, 4.38), paintMat);
  hull.position.set(0, 0.68, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  body.add(hull);

  // Sculpted flared wheel arches (4)
  const archGeo = new THREE.BoxGeometry(0.18, 0.36, 1.08);
  const archPos = [
    [-1.04, 0.66, 1.38],
    [1.04, 0.66, 1.38],
    [-1.07, 0.69, -1.36],
    [1.07, 0.69, -1.36],
  ];
  archPos.forEach(([x, y, z]) => {
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(x, y, z);
    arch.castShadow = true;
    body.add(arch);
  });

  // Side aero intake vents
  const ventGeo = new THREE.BoxGeometry(0.06, 0.26, 0.85);
  const vL = new THREE.Mesh(ventGeo, carbonMat);
  vL.position.set(-1.0, 0.68, -0.22);
  const vR = vL.clone();
  vR.position.x = 1.0;
  body.add(vL, vR);

  // Sloped aerodynamic nose (+Z front)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.36, 1.42), paintMat);
  nose.position.set(0, 0.62, 1.62);
  nose.rotation.x = 0.19;
  nose.castShadow = true;
  body.add(nose);

  // Front grille + carbon splitter lip
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 0.08), carbonMat);
  grille.position.set(0, 0.48, 2.27);
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.07, 0.46), carbonMat);
  splitter.position.set(0, 0.31, 2.28);
  body.add(grille, splitter);

  // Center racing stripes (dual subtle pins look super sleek!)
  const stripeGeo = new THREE.BoxGeometry(0.16, 0.025, 4.32);
  const stL = new THREE.Mesh(stripeGeo, stripeMat);
  stL.position.set(-0.14, 0.955, 0.0);
  const stR = stL.clone();
  stR.position.x = 0.14;
  body.add(stL, stR);

  // Cockpit greenhouse with sloped windshield & rear deck glass
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 1.72), glassMat);
  cabin.position.set(0, 1.13, -0.18);
  cabin.castShadow = true;
  body.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 0.72), glassMat);
  windshield.position.set(0, 1.12, 0.84);
  windshield.rotation.x = 0.62;
  body.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.82), glassMat);
  rearGlass.position.set(0, 1.12, -1.16);
  rearGlass.rotation.x = -0.52;
  body.add(rearGlass);

  // Roof cap + roof aero scoop
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 1.18), paintMat);
  roof.position.set(0, 1.37, -0.22);
  roof.castShadow = true;
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.56), carbonMat);
  scoop.position.set(0, 1.46, -0.28);
  body.add(roof, scoop);

  // Side mirrors
  const mirGeo = new THREE.BoxGeometry(0.28, 0.11, 0.16);
  const mL = new THREE.Mesh(mirGeo, paintMat);
  mL.position.set(-1.02, 1.0, 0.55);
  const mR = mL.clone();
  mR.position.x = 1.02;
  body.add(mL, mR);

  // Aggressive GT Rear Wing Spoiler
  const pylonGeo = new THREE.BoxGeometry(0.09, 0.48, 0.3);
  const pL = new THREE.Mesh(pylonGeo, carbonMat);
  pL.position.set(-0.66, 1.14, -1.96);
  const pR = pL.clone();
  pR.position.x = 0.66;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.075, 0.48), carbonMat);
  wing.position.set(0, 1.4, -2.02);
  wing.rotation.x = 0.14;
  wing.castShadow = true;
  const wingEndL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.56), paintMat);
  wingEndL.position.set(-1.14, 1.4, -2.02);
  const wingEndR = wingEndL.clone();
  wingEndR.position.x = 1.14;
  body.add(pL, pR, wing, wingEndL, wingEndR);

  // Headlights (+Z front)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff });
  const hGeo = new THREE.BoxGeometry(0.5, 0.11, 0.08);
  const hL = new THREE.Mesh(hGeo, headMat);
  hL.position.set(-0.66, 0.66, 2.25);
  const hR = hL.clone();
  hR.position.x = 0.66;
  body.add(hL, hR);

  if (addHeadlightBeam) {
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 14), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.16, 9.2);
    body.add(beam);
  }

  // Signature full-width rear LED lightbar (-Z rear)
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x8a0d0d });
  const lightbar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.095, 0.08), tailMat);
  lightbar.position.set(0, 0.78, -2.21);
  body.add(lightbar);

  // Rear diffuser + vertical fins + dual exhaust pipes
  const diff = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.24, 0.18), carbonMat);
  diff.position.set(0, 0.39, -2.22);
  body.add(diff);
  for (let fx of [-0.62, -0.2, 0.2, 0.62]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.28), carbonMat);
    fin.position.set(fx, 0.37, -2.24);
    body.add(fin);
  }

  const pipeGeo = new THREE.CylinderGeometry(0.095, 0.115, 0.3, 10);
  pipeGeo.rotateX(Math.PI / 2);
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd6, metalness: 0.92, roughness: 0.16 });
  const exL = new THREE.Mesh(pipeGeo, pipeMat);
  exL.position.set(-0.44, 0.4, -2.32);
  const exR = exL.clone();
  exR.position.x = 0.44;
  body.add(exL, exR);

  // Twin Nitro exhaust flames (outer cyan shell + bright white core)
  const flameGeo = new THREE.ConeGeometry(0.19, 1.65, 8);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.82);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.44, 0.4, -2.38);
  flameL.visible = false;
  const flameR = flameL.clone();
  flameR.position.x = 0.44;
  flameR.visible = false;
  body.add(flameL, flameR);

  // Detailed Wheels (tire + multi-spoke alloy rim + red brake caliper!)
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e7f0, metalness: 0.9, roughness: 0.16 });
  const caliperMat = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
  const tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.35, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.BoxGeometry(0.37, 0.08, 0.48);
  const calGeo = new THREE.BoxGeometry(0.16, 0.22, 0.14);

  const wheelConfigs = [
    { x: -1.03, y: 0.42, z: 1.38, front: true },
    { x: 1.03, y: 0.42, z: 1.38, front: true },
    { x: -1.06, y: 0.44, z: -1.36, front: false },
    { x: 1.06, y: 0.44, z: -1.36, front: false },
  ];

  const wheels = [];
  const frontPivots = [];
  wheelConfigs.forEach((wc) => {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);

    // Non-spinning brake caliper
    const caliper = new THREE.Mesh(calGeo, caliperMat);
    caliper.position.set(0, 0.04, wc.front ? -0.18 : 0.18);
    pivot.add(caliper);

    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const spoke1 = new THREE.Mesh(hubGeo, rimMat);
    const spoke2 = new THREE.Mesh(hubGeo, rimMat);
    spoke2.rotation.x = Math.PI / 2;
    spin.add(tire, rim, spoke1, spoke2);
    pivot.add(spin);
    root.add(pivot);
    wheels.push(spin);
    if (wc.front) frontPivots.push(pivot);
  });

  return {
    root,
    body,
    tailMat,
    flameL,
    flameR,
    flameMat,
    wheels,
    frontPivots,
  };
}
