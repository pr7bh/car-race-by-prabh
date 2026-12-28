import * as THREE from 'three';
import { addWind } from './scenery.js';

const _n = new THREE.Vector3();
const _m3 = new THREE.Matrix3();

// Copy of a leaf card whose normals point away from the crown's center: the whole crown is then
// shaded like one soft volume instead of a pile of flat cards
function roundedCard(geometry, matrix, center, lift = 0.35) {
  const geo = geometry.clone();
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  _m3.setFromMatrix4(matrix).transpose();
  for (let i = 0; i < pos.count; i++) {
    _n.fromBufferAttribute(pos, i).applyMatrix4(matrix).sub(center).normalize();
    _n.y += lift;
    _n.normalize().applyMatrix3(_m3).normalize();
    nor.setXYZ(i, _n.x, _n.y, _n.z);
  }
  return geo;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Botanical broadleaf branch cluster texture (hundreds of individual painted leaves + twigs + alpha cutout)
export function createLeafClusterTexture(palette = ['#2d5a27', '#3f7631', '#5a9439', '#20421c']) {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  // Subtle branching twig skeleton underneath leaves
  ctx.strokeStyle = '#473422';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  const cx = S / 2;
  const cy = S * 0.56;
  for (let b = 0; b < 7; b++) {
    const ang = -Math.PI + (b / 6) * Math.PI * 1.15 - 0.1 + (Math.random() - 0.5) * 0.2;
    const len = 130 + Math.random() * 75;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 40);
    ctx.quadraticCurveTo(cx + Math.cos(ang) * len * 0.5, cy + Math.sin(ang) * len * 0.4, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Paint ~240 layered individual botanical ovate leaves (dark interior -> sunlit tips)
  const leafCount = 240;
  for (let i = 0; i < leafCount; i++) {
    const t = i / leafCount;
    const r = Math.pow(Math.random(), 0.6) * 205;
    const ang = Math.random() * Math.PI * 2;
    const x = cx + Math.cos(ang) * r * 1.08;
    const y = S * 0.48 + Math.sin(ang) * r * 0.88;
    const rot = ang + (Math.random() - 0.5) * 1.4;
    const lw = 16 + Math.random() * 20;
    const lh = 9 + Math.random() * 11;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // Outer & top leaves brighter (realistic sunlit canopy!)
    const bright = (y < S * 0.45 ? 1 : 0) + (t > 0.55 ? 1 : 0);
    const colIdx = Math.min(palette.length - 1, Math.max(0, Math.floor(Math.random() * 2 + bright * 0.85)));
    ctx.fillStyle = palette[colIdx];

    ctx.beginPath();
    ctx.moveTo(-lw, 0);
    ctx.quadraticCurveTo(0, -lh * 1.25, lw, 0);
    ctx.quadraticCurveTo(0, lh * 1.25, -lw, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle midrib leaf vein highlight
    ctx.strokeStyle = 'rgba(205, 240, 145, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-lw * 0.85, 0);
    ctx.lineTo(lw * 0.82, 0);
    ctx.stroke();

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Feathered pinnate coastal palm frond alpha-cutout texture
export function createPalmFrondTexture() {
  const W = 256;
  const H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Central arching woody stem (rachis)
  const sg = ctx.createLinearGradient(0, H, 0, 0);
  sg.addColorStop(0, '#6e5c32');
  sg.addColorStop(0.5, '#4b7a32');
  sg.addColorStop(1, '#5d913a');
  ctx.strokeStyle = sg;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(W / 2, H);
  ctx.lineTo(W / 2, 18);
  ctx.stroke();

  // ~34 pairs of sharp drooping palm leaflets
  for (let i = 0; i < 34; i++) {
    const f = i / 33;
    const y = H - 22 - f * (H - 42);
    const envelope = Math.sin(Math.pow(f, 0.72) * Math.PI);
    const len = 28 + envelope * 94;

    for (const side of [-1, 1]) {
      ctx.fillStyle = i % 2 === 0 ? '#5a9a38' : (f > 0.55 ? '#7dba48' : '#437d2c');
      ctx.beginPath();
      ctx.moveTo(W / 2, y);
      ctx.quadraticCurveTo(W / 2 + side * len * 0.58, y - 14 - f * 10, W / 2 + side * len, y + 18 - f * 26);
      ctx.quadraticCurveTo(W / 2 + side * len * 0.45, y + 3 - f * 8, W / 2, y + 7);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Realistic alpine spruce / pine bough radial texture (with crisp needle tufts & snow dusting!)
export function createPineBoughTexture(withSnow = true) {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const cx = S / 2;
  const cy = S / 2;

  const arms = 11;
  for (let a = 0; a < arms; a++) {
    const ang = (a / arms) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
    const len = 185 + Math.random() * 58;

    // Needles radiating off each bough arm
    for (let d = 24; d < len; d += 5.5) {
      const bx = cx + Math.cos(ang) * d;
      const by = cy + Math.sin(ang) * d;
      const nLen = (1 - d / (len + 30)) * 46 + 10;

      for (const side of [-1, 1]) {
        const na = ang + side * (0.65 + Math.random() * 0.45);
        ctx.strokeStyle = d > len * 0.65 ? '#5f8f6a' : '#3c6a4a';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(na) * nLen, by + Math.sin(na) * nLen);
        ctx.stroke();

        // Natural light snow dusting on outer alpine bough tips
        if (withSnow && d > len * 0.3 && Math.random() > 0.42) {
          ctx.strokeStyle = 'rgba(236, 244, 252, 0.85)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(bx + Math.cos(na) * nLen * 0.35, by + Math.sin(na) * nLen * 0.35);
          ctx.lineTo(bx + Math.cos(na) * nLen * 0.92, by + Math.sin(na) * nLen * 0.92);
          ctx.stroke();
        }
      }
    }

    // Woody inner branch stem
    ctx.strokeStyle = '#3b2b1e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * len * 0.88, cy + Math.sin(ang) * len * 0.88);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Create shared material & geometry kit once per track
export function createTreeFactory(barkPBR, theme = 'day') {
  const barkMat = new THREE.MeshLambertMaterial({
    map: barkPBR.map,
    normalMap: barkPBR.normalMap,
  });

  const leafTex = createLeafClusterTexture(
    theme === 'day'
      ? ['#2c5a20', '#42802c', '#66a53c', '#8cc452']
      : ['#1f4030', '#2d5740', '#3f7252', '#528763']
  );
  const leafMat = addWind(new THREE.MeshLambertMaterial({
    map: leafTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  }), 0.07);

  const palmTex = createPalmFrondTexture();
  const palmMat = addWind(new THREE.MeshLambertMaterial({
    map: palmTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
  }), 0.12);

  const pineTex = createPineBoughTexture(theme === 'alpine');
  const pineMat = addWind(new THREE.MeshLambertMaterial({
    map: pineTex,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
  }), 0.03);

  const cardGeo = new THREE.PlaneGeometry(4.6, 4.6);
  // Drooping boughs: a flat plane would vanish when seen from the side
  const boughGeo = new THREE.PlaneGeometry(6.8, 6.8, 4, 4);
  boughGeo.rotateX(-Math.PI / 2);
  {
    const bp = boughGeo.attributes.position;
    const bn = boughGeo.attributes.normal;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i);
      const z = bp.getZ(i);
      const r = Math.hypot(x, z);
      bp.setY(i, -0.36 * r - 0.035 * r * r);
      _n.set(x * 0.32, 1, z * 0.32).normalize();
      bn.setXYZ(i, _n.x, _n.y, _n.z);
    }
  }

  // Curved palm frond geometry
  const frondGeo = new THREE.PlaneGeometry(2.1, 5.2, 2, 8);
  frondGeo.translate(0, 2.6, 0);
  const fp = frondGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const y = fp.getY(i);
    const x = fp.getX(i);
    const t = y / 5.2;
    // Graceful parabolic droop + slight V-fold across leaflet width
    fp.setZ(i, Math.pow(t, 1.85) * 2.1 - Math.abs(x) * 0.22);
    fp.setY(i, y * 0.86);
  }
  frondGeo.computeVertexNormals();

  function buildBroadleafTree(scale = 1, rand = Math.random) {
    const g = new THREE.Group();
    const h = 4.6 + rand() * 1.4;

    // Tapered organic main trunk
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.48, h, 8),
      barkMat
    );
    trunk.position.y = h * 0.5;
    trunk.rotation.z = (rand() - 0.5) * 0.08;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    // 4 angled branching limbs supporting lush overlapping leaf cards
    const crownCenter = new THREE.Vector3(0, h + 0.4, 0);
    const branchTips = [new THREE.Vector3(0, h + 1.8, 0)];
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2 + rand() * 0.5;
      const bLen = 2.1 + rand() * 0.9;
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, bLen, 6), barkMat);
      limb.position.set(Math.cos(ang) * 0.55, h * 0.72 + bLen * 0.22, Math.sin(ang) * 0.55);
      limb.rotation.z = -Math.cos(ang) * 0.62;
      limb.rotation.x = Math.sin(ang) * 0.62;
      limb.castShadow = true;
      g.add(limb);

      branchTips.push(new THREE.Vector3(Math.cos(ang) * 1.85, h + 0.3 + rand() * 0.9, Math.sin(ang) * 1.85));
    }

    // Multi-angle intersecting alpha-cutout leaf cluster cards for full 3D photographic canopy!
    branchTips.forEach((tip, idx) => {
      const planes = idx === 0 ? 4 : 3;
      for (let p = 0; p < planes; p++) {
        const card = new THREE.Mesh(cardGeo, leafMat);
        card.position.copy(tip).add(new THREE.Vector3((rand() - 0.5) * 0.85, (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.85));
        card.rotation.y = (p / planes) * Math.PI + rand() * 0.5;
        card.rotation.x = (rand() - 0.5) * 0.75;
        card.rotation.z = (rand() - 0.5) * 0.4;
        const cs = (idx === 0 ? 1.1 : 0.88) + rand() * 0.24;
        card.scale.setScalar(cs);
        card.updateMatrix();
        card.geometry = roundedCard(cardGeo, card.matrix, crownCenter);
        card.castShadow = true;
        g.add(card);
      }
    });

    g.scale.setScalar(scale);
    return g;
  }

  function buildPalmTree(scale = 1, rand = Math.random) {
    const g = new THREE.Group();
    const h = 8.4 + rand() * 3.4;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.45, h * 0.36, 0.2),
      new THREE.Vector3(1.15, h * 0.72, 0.05),
      new THREE.Vector3(1.55, h, -0.1),
    ]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.24, 7, false), barkMat);
    trunk.castShadow = true;
    g.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(1.55, h - 0.15, -0.1);
    const crownBelow = new THREE.Vector3(0, -2.5, 0);
    const frondCount = 17;
    for (let i = 0; i < frondCount; i++) {
      const ang = (i / frondCount) * Math.PI * 2 + rand() * 0.2;
      const frond = new THREE.Mesh(frondGeo, palmMat);
      // Lean outwards after turning, so that the fronds fan out in every direction
      frond.rotation.set([0.45, 0.85, 1.2][i % 3] + (rand() - 0.5) * 0.2, ang * 3, 0, 'YXZ');
      frond.scale.setScalar(0.92 + rand() * 0.25);
      frond.updateMatrix();
      frond.geometry = roundedCard(frondGeo, frond.matrix, crownBelow, 0.8);
      frond.castShadow = true;
      crown.add(frond);
    }
    g.add(crown);
    g.rotation.y = rand() * Math.PI * 2;
    g.scale.setScalar(scale);
    return g;
  }

  function buildPineTree(scale = 1, rand = Math.random) {
    const g = new THREE.Group();
    const h = 9.5 + rand() * 3.5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.44, h, 8), barkMat);
    trunk.position.y = h * 0.5;
    trunk.castShadow = true;
    g.add(trunk);

    // Tiered, drooping alpha-cutout pine bough whorls
    const tiers = 12;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const y = h * (0.28 + f * 0.78);
      const radiusScale = 1.15 * (1 - f * 0.76) + 0.16;
      const bough = new THREE.Mesh(boughGeo, pineMat);
      bough.position.y = y;
      bough.rotation.y = t * 1.17 + rand() * 0.3;
      bough.rotation.x = (rand() - 0.5) * 0.08;
      bough.scale.setScalar(radiusScale);
      bough.castShadow = true;
      g.add(bough);
    }
    g.scale.setScalar(scale);
    return g;
  }

  return {
    buildBroadleafTree,
    buildPalmTree,
    buildPineTree,
    dispose() {
      barkMat.dispose();
      leafTex.dispose();
      leafMat.dispose();
      palmTex.dispose();
      palmMat.dispose();
      pineTex.dispose();
      pineMat.dispose();
      cardGeo.dispose();
      boughGeo.dispose();
      frondGeo.dispose();
    },
  };
}
