import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createAsphaltTexture(theme = 'day') {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');

  // Rich base asphalt
  ctx.fillStyle = theme === 'night' ? '#191d27' : theme === 'alpine' ? '#2c313b' : '#2f343e';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle macro tonal patches so road never looks flat/tiled
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 24 + Math.random() * 56;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    g.addColorStop(0, shade);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine aggregate stone grain
  for (let i = 0; i < 22000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.34)`;
    ctx.fillRect(x, y, 1.5 + Math.random(), 1.5 + Math.random());
  }

  // Worn rubber racing groove tracks
  const groove = ctx.createLinearGradient(0, 0, 512, 0);
  groove.addColorStop(0.0, 'rgba(0,0,0,0.28)');
  groove.addColorStop(0.14, 'rgba(0,0,0,0.04)');
  groove.addColorStop(0.28, 'rgba(0,0,0,0.22)');
  groove.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  groove.addColorStop(0.72, 'rgba(0,0,0,0.22)');
  groove.addColorStop(0.86, 'rgba(0,0,0,0.04)');
  groove.addColorStop(1.0, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = groove;
  ctx.fillRect(0, 0, 512, 512);

  // Outer edge white / neon lines
  const edgeCol = theme === 'night' ? '#4df4ff' : '#f4f6f9';
  ctx.fillStyle = edgeCol;
  ctx.fillRect(14, 0, 11, 512);
  ctx.fillRect(487, 0, 11, 512);

  // Subtle inner shoulder pinstripe
  ctx.fillStyle = theme === 'night' ? 'rgba(255,47,168,0.45)' : 'rgba(255,255,255,0.2)';
  ctx.fillRect(32, 0, 3, 512);
  ctx.fillRect(477, 0, 3, 512);

  // Crisp center dashed line
  ctx.fillStyle = theme === 'night' ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.82)';
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(251, y + 18, 10, 68);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createCurbTexture(colorA = '#e32626', colorB = '#f6f7fb') {
  const c = makeCanvas(64, 256);
  const ctx = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(0, i * 64, 64, 64);
    // Subtle bevel / scuff
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, i * 64, 6, 64);
    ctx.fillRect(58, i * 64, 6, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBarrierTexture(theme = 'day') {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = theme === 'night' ? '#1c2335' : '#d5dde6';
  ctx.fillRect(0, 0, 128, 256);

  // Horizontal metal rail seams
  ctx.fillStyle = theme === 'night' ? '#101522' : '#9aa6b5';
  ctx.fillRect(34, 0, 8, 256);
  ctx.fillRect(86, 0, 8, 256);

  // Alternating racing stripe block
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = theme === 'night'
      ? (y % 128 === 0 ? '#00d9ff' : '#2a3350')
      : (y % 128 === 0 ? '#e62e2d' : '#f4f6f9');
    ctx.fillRect(0, y, 16, 64);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createChevronTexture(theme = 'day') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = theme === 'night' ? '#0e1424' : '#111419';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = theme === 'night' ? '#00f0ff' : '#ffc400';
  ctx.lineWidth = 22;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(32, 20);
  ctx.lineTo(94, 64);
  ctx.lineTo(32, 108);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingWindowTexture(accent = '#00f0ff') {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e1424';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 18; y < 500; y += 22) {
    for (let x = 14; x < 242; x += 26) {
      const r = Math.random();
      if (r < 0.28) continue; // unlit window
      ctx.fillStyle = r > 0.88 ? accent : r > 0.65 ? '#ffe7ad' : '#65b4ff';
      ctx.globalAlpha = 0.45 + Math.random() * 0.5;
      ctx.fillRect(x, y, 16, 11);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture() {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 128, 16, 64, 128, 108);
  g.addColorStop(0, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.scale(0.62, 1.0);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 206, 256);
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

export function createCheckerTexture() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      ctx.fillStyle = ((x / sq) + (y / sq)) % 2 === 0 ? '#ffffff' : '#111318';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createGroundTexture(baseColor, altColor, gridLine = null) {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const sz = 2 + Math.random() * 7;
    ctx.fillStyle = altColor;
    ctx.globalAlpha = 0.08 + Math.random() * 0.16;
    ctx.fillRect(x, y, sz, sz);
  }
  ctx.globalAlpha = 1;

  if (gridLine) {
    ctx.strokeStyle = gridLine;
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBillboardTexture(title, subtitle, bg, accent) {
  const c = makeCanvas(512, 160);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 22, 160);
  ctx.fillRect(490, 0, 22, 160);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 58px Impact, "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 68);

  ctx.fillStyle = accent;
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 122);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSmokeTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.45, 'rgba(235,240,248,0.48)');
  g.addColorStop(1, 'rgba(235,240,248,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createEnvTexture(topColor, horizonColor, bottomColor) {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, topColor);
  g.addColorStop(0.48, horizonColor);
  g.addColorStop(0.54, bottomColor);
  g.addColorStop(1.0, '#11161f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  // Bright sun/city reflection spot for crisp specular sheen on car paint
  const s = ctx.createRadialGradient(180, 42, 2, 180, 42, 38);
  s.addColorStop(0, 'rgba(255,252,240,0.95)');
  s.addColorStop(0.35, 'rgba(255,240,200,0.35)');
  s.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = s;
  ctx.fillRect(140, 4, 80, 80);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyDome(topColor, horizonColor, bottomColor, sunDir, sunColor = '#fff2cf', theme = 'day') {
  const c = makeCanvas(2, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topColor);
  g.addColorStop(0.48, horizonColor);
  g.addColorStop(0.56, bottomColor);
  g.addColorStop(1, bottomColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const group = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(960, 32, 20),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
  );
  group.add(dome);

  if (theme === 'night') {
    // Crisp twinkling starfield
    const starPositions = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 880;
      starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPositions[i * 3 + 1] = Math.cos(phi) * r + 40;
      starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({ color: 0xe6f2ff, size: 2.6, fog: false, transparent: true, opacity: 0.85 })
    );
    group.add(stars);
  } else {
    // Soft stylized layered clouds drifting high across the sky
    const cloudMat = new THREE.MeshBasicMaterial({
      color: theme === 'alpine' ? 0xeaf2fa : 0xfff3e2,
      transparent: true,
      opacity: theme === 'alpine' ? 0.55 : 0.72,
      fog: false,
    });
    for (let i = 0; i < 18; i++) {
      const cluster = new THREE.Group();
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.25;
      const dist = 420 + Math.random() * 260;
      const h = 115 + Math.random() * 90;
      cluster.position.set(Math.cos(ang) * dist, h, Math.sin(ang) * dist);
      cluster.rotation.y = ang + Math.PI / 2;

      const puffs = 3 + Math.floor(Math.random() * 2);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(18 + Math.random() * 16, 10, 8),
          cloudMat
        );
        puff.scale.set(1.8, 0.52, 1.0);
        puff.position.set((p - 1.2) * 26, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10);
        cluster.add(puff);
      }
      group.add(cluster);
    }
  }

  if (sunDir) {
    const d = sunDir.clone().normalize().multiplyScalar(840);
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(theme === 'night' ? 18 : 28, 16, 16),
      new THREE.MeshBasicMaterial({ color: sunColor, fog: false })
    );
    sun.position.copy(d);
    group.add(sun);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(theme === 'night' ? 42 : 68, 16, 16),
      new THREE.MeshBasicMaterial({ color: sunColor, transparent: true, opacity: theme === 'night' ? 0.14 : 0.22, fog: false })
    );
    halo.position.copy(d);
    group.add(halo);
  }

  return group;
}
