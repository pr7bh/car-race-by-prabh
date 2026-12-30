import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// The road over its whole width, about 21 m long: worn tar with lines. Its fine grain is added in the shader
// (see asphalt.js).
export function createRoadTexture(theme = 'day') {
  const S = 1024;
  const canvas = makeCanvas(S, S);
  const d = canvas.getContext('2d');
  d.fillStyle = theme === 'night' ? '#171b25' : theme === 'alpine' ? '#292e38' : '#2d323c';
  d.fillRect(0, 0, S, S);

  // Lighter and darker patches
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const rad = 40 + Math.random() * 110;
    const g = d.createRadialGradient(x, y, 4, x, y, rad);
    g.addColorStop(0, Math.random() > 0.45 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 20000; i++) {
    const v = 22 + Math.floor(Math.random() * 62);
    const size = 1 + Math.random() * 2.4;
    d.fillStyle = `rgba(${v},${v + 2},${v + 6},0.14)`;
    d.fillRect(Math.random() * S, Math.random() * S, size, size);
  }

  // Rubber where the tires run
  const rubber = d.createLinearGradient(0, 0, S, 0);
  for (const [at, color] of [[0, 'rgba(0,0,0,0.28)'], [0.16, 'rgba(0,0,0,0.02)'], [0.3, 'rgba(0,0,0,0.24)'], [0.5, 'rgba(255,255,255,0.04)'], [0.7, 'rgba(0,0,0,0.24)'], [0.84, 'rgba(0,0,0,0.02)'], [1, 'rgba(0,0,0,0.28)']]) rubber.addColorStop(at, color);
  d.fillStyle = rubber;
  d.fillRect(0, 0, S, S);

  // A few cracks. They wander, and none of them runs all the way across.
  d.lineCap = 'round';
  for (const [from, to, at] of [[60, 470, 210], [560, 900, 700], [300, 640, 890]]) {
    let y = at;
    d.beginPath();
    d.moveTo(from, y);
    for (let x = from + 7; x <= to; x += 7) {
      y += (Math.random() - 0.5) * 7 + (at - y) * 0.03;
      d.lineTo(x, y);
    }
    d.strokeStyle = 'rgba(8, 9, 12, 0.32)';
    d.lineWidth = 1.6;
    d.stroke();
  }

  // Lines along the edges, and a dashed one in the middle
  d.fillStyle = theme === 'night' ? '#4df4ff' : '#f4f6fa';
  d.fillRect(28, 0, 22, S);
  d.fillRect(S - 50, 0, 22, S);
  d.fillStyle = theme === 'night' ? 'rgba(255,47,168,0.55)' : 'rgba(255,255,255,0.22)';
  d.fillRect(62, 0, 6, S);
  d.fillRect(S - 68, 0, 6, S);
  d.fillStyle = theme === 'night' ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.86)';
  for (let y = 0; y < S; y += 256) d.fillRect(S / 2 - 10, y + 36, 20, 136);

  // Traffic wears the paint off
  for (let i = 0; i < 16000; i++) {
    const x = [28, S / 2 - 10, S - 50][i % 3] + Math.random() * 22;
    d.fillStyle = `rgba(34, 38, 46, ${0.06 + Math.random() ** 2 * 0.34})`;
    d.fillRect(x, Math.random() * S, 1, 1 + Math.random() * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

// Guardrail of three steel beams, one above the other, bolted to posts. The picture shows 8 meters of it, 1.4
// meters high.
export function createBarrierPBR(theme = 'day') {
  const W = 1024;
  const H = 192;
  const night = theme === 'night';
  const M = W / 8; // pixels per meter along the rail
  const row = (h) => (1 - h / 1.4) * H;
  const rgb = (values) => `rgb(${values.map((v) => Math.round(v * 255)).join()})`;
  const [color, normal] = [makeCanvas(W, H), makeCanvas(W, H)];
  const [c, n] = [color.getContext('2d'), normal.getContext('2d')];

  // In the dark behind the beams stands a post every two meters
  c.fillStyle = '#121213';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#6b6b70';
  for (let x = 0; x <= 8; x += 2) c.fillRect((x - 0.06) * M, 0, 0.12 * M, H);
  n.fillStyle = '#8080ff';
  n.fillRect(0, 0, W, H);

  const HALF = 0.185;
  const metal = night ? [0.42, 0.44, 0.48] : [0.69, 0.72, 0.75];
  for (const [beam, middle] of [0.25, 0.7, 1.15].entries()) {
    const top = Math.ceil(row(middle + HALF) - 0.5);
    const bottom = Math.floor(row(middle - HALF) - 0.5);
    for (let y = top; y <= bottom; y++) {
      const angle = Math.PI * 2 * ((1 - (y + 0.5) / H) * 1.4 - middle) / HALF; // folded like a W
      const shade = 0.68 + 0.32 * Math.sqrt(0.5 - 0.5 * Math.cos(angle));
      const slope = -0.62 * Math.sin(angle);
      const length = Math.hypot(slope, 1);
      n.fillStyle = rgb([0.5, slope / length * 0.5 + 0.5, 0.5 / length + 0.5]);
      n.fillRect(0, y, W, 1);
      const paints = beam === 2 && !night ? [[0.82, 0.105, 0.085], [0.95, 0.95, 0.93]] : [metal, metal];
      for (let x = 0; x < 8; x += 2) {
        c.fillStyle = rgb(paints[(x / 2) % 2].map((v) => v * shade));
        c.fillRect(x * M, y, 2 * M, 1);
      }
    }
    c.fillStyle = 'rgba(0, 0, 0, 0.6)'; // one beam ends, the next one begins
    for (const x of [3, 7]) c.fillRect((x - 0.012) * M, top, 0.024 * M, bottom - top + 1);
    if (night && beam === 1) {
      c.fillStyle = rgb([0.07, 0.6, 0.72]); // reflectors
      for (let x = 0.5; x < 8; x++) c.fillRect((x - 0.09) * M, row(middle + 0.037), 0.18 * M, (0.074 / 1.4) * H);
    }
    for (let x = 0; x <= 8; x += 2) { // bolts
      c.fillStyle = '#58585b';
      const round = n.createLinearGradient((x - 0.03) * M, 0, (x + 0.03) * M, 0);
      round.addColorStop(0, '#4780f2');
      round.addColorStop(1, '#b980f2');
      n.fillStyle = round;
      for (const ctx of [c, n]) {
        ctx.beginPath();
        ctx.arc(x * M, row(middle), 0.03 * M, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Dirt: large soft stains, and fine scratches along the beams. Both fit together at the ends of the picture.
  c.globalCompositeOperation = 'multiply';
  for (const [across, down, darkest] of [[14, 6, 0.84], [24, 66, 0.92]]) {
    const small = makeCanvas(across + 1, down);
    const s = small.getContext('2d');
    for (let i = 0; i < across * down; i++) {
      s.fillStyle = rgb(Array(3).fill(darkest + (1 - darkest) * Math.random()));
      const x = i % across;
      for (const place of x ? [x] : [0, across]) s.fillRect(place, Math.floor(i / across), 1, 1);
    }
    c.drawImage(small, 0.5, 0.5, across, down - 1, 0, 0, W, H);
  }
  c.globalCompositeOperation = 'source-over';

  // Black marks where cars have touched it
  for (let i = 0; i < 9; i++) {
    const [x, y, long] = [Math.random() * W, H * (0.25 + Math.random() * 0.5), 60 + Math.random() * 180];
    const mark = c.createLinearGradient(x, 0, x + long, 0);
    mark.addColorStop(0, 'rgba(15,15,18,0)');
    mark.addColorStop(0.3, `rgba(15,15,18,${0.15 + Math.random() * 0.3})`);
    mark.addColorStop(1, 'rgba(15,15,18,0)');
    c.fillStyle = mark;
    c.fillRect(x, y, long, 2 + Math.random() * 5);
  }

  const wrap = (canvas) => {
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  };
  const map = wrap(color);
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap: wrap(normal) };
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

// Number plate, 52 x 11 cm
export function createPlateTexture(text) {
  const canvas = makeCanvas(416, 90);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#15161a';
  ctx.fillRect(0, 0, 416, 90);
  ctx.fillStyle = '#eef0ee';
  ctx.fillRect(4, 4, 408, 82);
  ctx.fillStyle = '#1d4fa8';
  ctx.fillRect(4, 4, 34, 82);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px Saira, sans-serif';
  ctx.fillText('GT', 21, 76);
  ctx.fillStyle = '#101114';
  ctx.font = '700 70px Saira, sans-serif';
  ctx.fillText(text, 226, 70, 350);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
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

// Round lamp made of many LEDs, in white
export function createLedTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = -10; row <= 10; row++) {
    for (let col = -11; col <= 11; col++) {
      const x = 128 + (col + (row & 1) * 0.5) * 12.5;
      const y = 128 + row * 10.8;
      const led = ctx.createRadialGradient(x, y, 0, x, y, 6);
      led.addColorStop(0, '#ffffff');
      led.addColorStop(0.45, '#f2f2f2');
      led.addColorStop(1, 'rgba(90, 90, 90, 0)');
      ctx.fillStyle = led;
      ctx.fillRect(x - 6, y - 6, 12, 12);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
