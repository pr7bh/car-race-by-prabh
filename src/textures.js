import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// High-res PBR asphalt set: diffuse + bumpMap + roughnessMap
export function createAsphaltPBR(theme = 'day') {
  const S = 1024;
  const diffC = makeCanvas(S, S);
  const bumpC = makeCanvas(S, S);
  const roughC = makeCanvas(S, S);
  const d = diffC.getContext('2d');
  const b = bumpC.getContext('2d');
  const r = roughC.getContext('2d');

  // Base diffuse
  d.fillStyle = theme === 'night' ? '#171b25' : theme === 'alpine' ? '#292e38' : '#2d323c';
  d.fillRect(0, 0, S, S);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, S, S);
  r.fillStyle = theme === 'night' ? '#929292' : '#cfcfcf';
  r.fillRect(0, 0, S, S);

  // Macro asphalt tonal weathering patches
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const rad = 40 + Math.random() * 110;
    const g = d.createRadialGradient(x, y, 4, x, y, rad);
    g.addColorStop(0, Math.random() > 0.45 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    // Night damp puddle reflections
    if (theme === 'night' && Math.random() > 0.6) {
      const rg = r.createRadialGradient(x, y, 4, x, y, rad * 0.7);
      rg.addColorStop(0, 'rgba(42,42,42,0.85)');
      rg.addColorStop(1, 'rgba(146,146,146,0)');
      r.fillStyle = rg;
      r.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }

  // Realistic fine stone aggregate (shared between diffuse & bump!)
  for (let i = 0; i < 42000; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const sz = 1 + Math.random() * 2.4;
    const v = 22 + Math.floor(Math.random() * 62);
    d.fillStyle = `rgba(${v},${v + 2},${v + 6},0.34)`;
    d.fillRect(x, y, sz, sz);

    const bv = 95 + Math.floor(Math.random() * 75);
    b.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
    b.fillRect(x, y, sz, sz);
  }

  // Subtle longitudinal rubber tire grooves (slightly smoother/shinier in roughnessMap)
  const grooveD = d.createLinearGradient(0, 0, S, 0);
  grooveD.addColorStop(0.0, 'rgba(0,0,0,0.28)');
  grooveD.addColorStop(0.16, 'rgba(0,0,0,0.02)');
  grooveD.addColorStop(0.30, 'rgba(0,0,0,0.24)');
  grooveD.addColorStop(0.50, 'rgba(255,255,255,0.04)');
  grooveD.addColorStop(0.70, 'rgba(0,0,0,0.24)');
  grooveD.addColorStop(0.84, 'rgba(0,0,0,0.02)');
  grooveD.addColorStop(1.0, 'rgba(0,0,0,0.28)');
  d.fillStyle = grooveD;
  d.fillRect(0, 0, S, S);

  const grooveR = r.createLinearGradient(0, 0, S, 0);
  grooveR.addColorStop(0.0, 'rgba(235,235,235,0.45)');
  grooveR.addColorStop(0.30, 'rgba(110,110,110,0.55)');
  grooveR.addColorStop(0.50, 'rgba(210,210,210,0.25)');
  grooveR.addColorStop(0.70, 'rgba(110,110,110,0.55)');
  grooveR.addColorStop(1.0, 'rgba(235,235,235,0.45)');
  r.fillStyle = grooveR;
  r.fillRect(0, 0, S, S);

  // Crisp subtle tar expansion seams
  d.strokeStyle = 'rgba(10,12,16,0.35)';
  d.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const sy = 80 + i * 165;
    d.beginPath();
    d.moveTo(0, sy);
    for (let sx = 64; sx <= S; sx += 64) {
      d.lineTo(sx, sy + (Math.random() - 0.5) * 14);
    }
    d.stroke();
  }

  // Painted edge lines (slightly glossy!)
  const edgeCol = theme === 'night' ? '#4df4ff' : '#f4f6fa';
  d.fillStyle = edgeCol;
  d.fillRect(28, 0, 22, S);
  d.fillRect(S - 50, 0, 22, S);
  r.fillStyle = '#555555';
  r.fillRect(28, 0, 22, S);
  r.fillRect(S - 50, 0, 22, S);

  // Subtle inner racing pinstripe
  d.fillStyle = theme === 'night' ? 'rgba(255,47,168,0.55)' : 'rgba(255,255,255,0.22)';
  d.fillRect(62, 0, 6, S);
  d.fillRect(S - 68, 0, 6, S);

  // Crisp dashed center markings
  d.fillStyle = theme === 'night' ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.86)';
  for (let y = 0; y < S; y += 256) {
    d.fillRect(S / 2 - 10, y + 36, 20, 136);
    r.fillStyle = '#5c5c5c';
    r.fillRect(S / 2 - 10, y + 36, 20, 136);
  }

  const wrap = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 16;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: wrap(diffC, true),
    bumpMap: wrap(bumpC, false),
    roughnessMap: wrap(roughC, false),
  };
}

export function createCarbonTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#12151c';
  ctx.fillRect(0, 0, S, S);
  const step = 8;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const odd = ((x / step) + (y / step)) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + step, y + step);
      if (odd) {
        g.addColorStop(0, '#2a303d');
        g.addColorStop(1, '#10131a');
      } else {
        g.addColorStop(0, '#161a24');
        g.addColorStop(1, '#262c38');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, y, step, step);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCurbTexture(colorA = '#e32626', colorB = '#f6f7fb') {
  const c = makeCanvas(128, 512);
  const ctx = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(0, i * 128, 128, 128);
    // Concrete wear & tire rubber scuffs
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, i * 128, 14, 128);
    ctx.fillRect(114, i * 128, 14, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, i * 128 + 124, 128, 4);
  }
  for (let i = 0; i < 2000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 128, Math.random() * 512, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createBarrierPBR(theme = 'day') {
  const diffC = makeCanvas(256, 512);
  const bumpC = makeCanvas(256, 512);
  const d = diffC.getContext('2d');
  const b = bumpC.getContext('2d');

  d.fillStyle = theme === 'night' ? '#1c2335' : '#ced6e0';
  d.fillRect(0, 0, 256, 512);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, 256, 512);

  // Corrugated steel W-beam rails
  for (const ry of [60, 140, 210]) {
    d.fillStyle = theme === 'night' ? '#0f1422' : '#8d99a8';
    d.fillRect(ry, 0, 16, 512);
    d.fillStyle = theme === 'night' ? '#313d59' : '#e8edf2';
    d.fillRect(ry + 16, 0, 10, 512);
    b.fillStyle = '#383838';
    b.fillRect(ry, 0, 16, 512);
    b.fillStyle = '#d8d8d8';
    b.fillRect(ry + 16, 0, 12, 512);
  }

  // Painted sponsor/safety stripe along top edge
  for (let y = 0; y < 512; y += 128) {
    d.fillStyle = theme === 'night'
      ? (y % 256 === 0 ? '#00d9ff' : '#2a3350')
      : (y % 256 === 0 ? '#e62e2d' : '#f4f6f9');
    d.fillRect(0, y, 36, 128);
    // Steel post rivets
    d.fillStyle = '#242a36';
    d.fillRect(40, y + 60, 12, 12);
    b.fillStyle = '#222222';
    b.fillRect(40, y + 60, 12, 12);
  }

  const wrap = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return { map: wrap(diffC, true), bumpMap: wrap(bumpC, false) };
}

export function createGroundTexture(baseColor, altColor, gridLine = null) {
  const S = 512;
  const diffC = makeCanvas(S, S);
  const d = diffC.getContext('2d');

  d.fillStyle = baseColor;
  d.fillRect(0, 0, S, S);

  for (let i = 0; i < 20000; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const sz = 1.5 + Math.random() * 6;
    d.fillStyle = altColor;
    d.globalAlpha = 0.08 + Math.random() * 0.16;
    d.fillRect(x, y, sz, sz);
  }
  d.globalAlpha = 1;

  if (gridLine) {
    d.strokeStyle = gridLine;
    d.lineWidth = 2;
    for (let i = 0; i <= S; i += 64) {
      d.beginPath();
      d.moveTo(i, 0);
      d.lineTo(i, S);
      d.stroke();
      d.beginPath();
      d.moveTo(0, i);
      d.lineTo(S, i);
      d.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(diffC);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(38, 38);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChevronTexture(theme = 'day') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = theme === 'night' ? '#0d1323' : '#111419';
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

export function createDistanceBoardTexture(label) {
  const c = makeCanvas(128, 160);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f6f9';
  ctx.fillRect(0, 0, 128, 160);
  ctx.strokeStyle = '#111419';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 152);
  ctx.fillStyle = '#111419';
  ctx.font = '900 58px Impact, "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 82);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingWindowTexture(accent = '#00f0ff') {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c1220';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 16; y < 502; y += 20) {
    for (let x = 12; x < 244; x += 24) {
      const r = Math.random();
      if (r < 0.25) continue;
      ctx.fillStyle = r > 0.88 ? accent : r > 0.62 ? '#ffe5a3' : '#70bcff';
      ctx.globalAlpha = 0.45 + Math.random() * 0.55;
      ctx.fillRect(x, y, 15, 11);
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
  const W = 64;
  const H = 128;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const image = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Meters from the outline of a car on a plane of about 3 x 5.5 m: dark below it, gone half a meter further
      const dx = Math.max(0, Math.abs((x + 0.5) / W - 0.5) * 2.95 - 0.62);
      const dy = Math.max(0, Math.abs((y + 0.5) / H - 0.5) * 5.5 - 1.92);
      const t = Math.min(1, Math.hypot(dx, dy) / 0.8);
      image.data[(y * W + x) * 4 + 3] = 255 * (1 - t * t * (3 - 2 * t));
    }
  }
  ctx.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(c);
}

// Soft feathered dual-projector LED headlight ground projection (zero hard box edges!)
export function createHeadlightConeTexture() {
  const W = 256;
  const H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  // Two soft overlapping elliptical projector cones fanning forward (+Z maps bottom->top)
  const drawBeam = (baseX, spreadX) => {
    const g = ctx.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0.0, 'rgba(235, 248, 255, 0.58)');
    g.addColorStop(0.18, 'rgba(220, 242, 255, 0.34)');
    g.addColorStop(0.55, 'rgba(195, 232, 255, 0.12)');
    g.addColorStop(1.0, 'rgba(180, 225, 255, 0.0)');
    ctx.fillStyle = g;

    ctx.beginPath();
    ctx.moveTo(baseX - 10, H);
    ctx.quadraticCurveTo(spreadX - 58, H * 0.42, spreadX - 78, 0);
    ctx.lineTo(spreadX + 78, 0);
    ctx.quadraticCurveTo(spreadX + 58, H * 0.42, baseX + 10, H);
    ctx.closePath();
    ctx.fill();
  };

  // Use subtle radial blur masking for buttery soft lateral falloff
  ctx.filter = 'blur(14px)';
  drawBeam(W * 0.36, W * 0.30);
  drawBeam(W * 0.64, W * 0.70);
  ctx.filter = 'none';

  // Soft outer vignette fade so zero edge ever touches canvas bounds
  ctx.globalCompositeOperation = 'destination-in';
  const maskX = ctx.createLinearGradient(0, 0, W, 0);
  maskX.addColorStop(0.0, 'rgba(0,0,0,0)');
  maskX.addColorStop(0.18, 'rgba(0,0,0,1)');
  maskX.addColorStop(0.82, 'rgba(0,0,0,1)');
  maskX.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = maskX;
  ctx.fillRect(0, 0, W, H);

  const maskY = ctx.createLinearGradient(0, 0, 0, H);
  maskY.addColorStop(0.0, 'rgba(0,0,0,0)');
  maskY.addColorStop(0.18, 'rgba(0,0,0,1)');
  maskY.addColorStop(0.95, 'rgba(0,0,0,1)');
  maskY.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = maskY;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createUnderglowTexture() {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 128, 12, 64, 128, 108);
  g.addColorStop(0.0, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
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
  tex.anisotropy = 16;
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
  // Same size as the real HDRIs, so swapping one in later does not force a shader recompile
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');
  ctx.scale(2, 2);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, topColor);
  g.addColorStop(0.46, horizonColor);
  g.addColorStop(0.54, bottomColor);
  g.addColorStop(1.0, '#10151e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  // Studio-grade skybox reflection bands for liquid clearcoat car paint
  const band = ctx.createLinearGradient(0, 86, 0, 122);
  band.addColorStop(0, 'rgba(255,255,255,0)');
  band.addColorStop(0.5, 'rgba(255,248,236,0.48)');
  band.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 86, 512, 36);

  const s = ctx.createRadialGradient(360, 84, 4, 360, 84, 72);
  s.addColorStop(0, 'rgba(255,252,240,1.0)');
  s.addColorStop(0.32, 'rgba(255,238,195,0.45)');
  s.addColorStop(1, 'rgba(255,238,195,0)');
  ctx.fillStyle = s;
  ctx.fillRect(280, 10, 160, 150);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
