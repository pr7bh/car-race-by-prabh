import { gearFor, revsIn } from './gearbox.js';

export function formatTime(sec) {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return '--:--.--';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const s = Math.floor(rem);
  const cs = Math.floor((rem - s) * 100);
  return `${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function ordinal(n) {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

export class MinimapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bounds = null;
    this.samples = [];
  }

  setTrack(track) {
    this.samples = track.samples;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of this.samples) {
      if (s.point.x < minX) minX = s.point.x;
      if (s.point.x > maxX) maxX = s.point.x;
      if (s.point.z < minZ) minZ = s.point.z;
      if (s.point.z > maxZ) maxZ = s.point.z;
    }
    this.unit = this.canvas.width / 170; // drawn at twice its size, for sharp lines
    const pad = 18 * this.unit;
    const w = this.canvas.width - pad * 2;
    const h = this.canvas.height - pad * 2;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min(w / spanX, h / spanZ);
    const offX = (this.canvas.width - spanX * scale) * 0.5;
    const offZ = (this.canvas.height - spanZ * scale) * 0.5;
    this.bounds = { minX, minZ, scale, offX, offZ };
    this.drawOutline();
  }

  // The circuit never changes during a race: draw it once and reuse the picture
  drawOutline() {
    this.outline = this.outline || document.createElement('canvas');
    this.outline.width = this.canvas.width;
    this.outline.height = this.canvas.height;
    const ctx = this.outline.getContext('2d');
    ctx.beginPath();
    for (let i = 0; i < this.samples.length; i += 2) {
      const p = this.samples[i].point;
      const [cx, cy] = this.toCanvas(p.x, p.z);
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6,7,13,0.6)';
    ctx.lineWidth = 8 * this.unit;
    ctx.stroke();
    ctx.strokeStyle = '#f3f5fa';
    ctx.lineWidth = 3 * this.unit;
    ctx.stroke();

    // Start line tick
    const s0 = this.samples[0];
    const [sx, sy] = this.toCanvas(s0.point.x, s0.point.z);
    ctx.fillStyle = '#ff2b20';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.5 * this.unit, 0, Math.PI * 2);
    ctx.fill();
  }

  toCanvas(x, z) {
    const b = this.bounds;
    return [b.offX + (x - b.minX) * b.scale, b.offZ + (z - b.minZ) * b.scale];
  }

  draw(racers, traffic = []) {
    if (!this.bounds || !this.samples.length) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.drawImage(this.outline, 0, 0);

    // Traffic vehicles (subtle small markers; oncoming in amber)
    for (const v of traffic) {
      const [vx, vy] = this.toCanvas(v.pos.x, v.pos.z);
      ctx.beginPath();
      ctx.arc(vx, vy, 2.2 * this.unit, 0, Math.PI * 2);
      ctx.fillStyle = v.dirSign < 0 ? 'rgba(255,184,0,0.85)' : 'rgba(215,224,238,0.68)';
      ctx.fill();
    }

    // Cars (draw player on top)
    const ordered = [...racers].sort((a, b) => (a.isPlayer ? 1 : b.isPlayer ? -1 : 0));
    for (const r of ordered) {
      const [rx, ry] = this.toCanvas(r.pos.x, r.pos.z);
      ctx.beginPath();
      ctx.arc(rx, ry, (r.isPlayer ? 5.2 : 3.8) * this.unit, 0, Math.PI * 2);
      ctx.fillStyle = r.isPlayer ? '#ff2b20' : `#${r.color.toString(16).padStart(6, '0')}`;
      ctx.fill();
      if (r.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 * this.unit;
        ctx.stroke();
      }
    }
  }
}

// Rev counter with the nitro level as an outer ring. The dial itself is drawn once, then only the
// needle and the two rings change.
const DIAL_FROM = Math.PI * 0.72;
const DIAL_SWEEP = Math.PI * 1.28;
const RED_FROM = 7 / 8;

class Dial {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.drawn = 0;
    this.face = document.createElement('canvas');
    this.face.width = this.face.height = canvas.width;
    this.#drawFace();
    // Once more with the right letters
    document.fonts?.load('italic 700 30px Saira').then(() => { this.#drawFace(); this.last = null; }).catch(() => {});
  }

  #arc(ctx, radius, from, to, width, color) {
    ctx.beginPath();
    ctx.arc(this.middle, this.middle, radius, DIAL_FROM + DIAL_SWEEP * from, DIAL_FROM + DIAL_SWEEP * to);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  #drawFace() {
    const size = this.canvas.width;
    const c = (this.middle = size / 2);
    const ctx = this.face.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    const shade = ctx.createRadialGradient(c, c, 0, c, c, c);
    shade.addColorStop(0, 'rgba(6,7,13,0.72)');
    shade.addColorStop(0.82, 'rgba(6,7,13,0.58)');
    shade.addColorStop(1, 'rgba(6,7,13,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);
    this.#arc(ctx, 212, 0, 1, 12, 'rgba(243,245,250,0.16)');
    this.#arc(ctx, 186, 0, RED_FROM, 20, 'rgba(243,245,250,0.16)');
    this.#arc(ctx, 186, RED_FROM, 1, 20, 'rgba(255,43,32,0.55)');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 700 30px Saira, sans-serif';
    for (let i = 0; i <= 40; i++) {
      const a = DIAL_FROM + (DIAL_SWEEP * i) / 40;
      const major = i % 5 === 0;
      const x = Math.cos(a);
      const y = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(c + x * 172, c + y * 172);
      ctx.lineTo(c + x * (major ? 152 : 163), c + y * (major ? 152 : 163));
      ctx.lineWidth = major ? 5 : 2.5;
      ctx.strokeStyle = ctx.fillStyle = i >= RED_FROM * 40 ? '#ff5a50' : '#f3f5fa';
      ctx.stroke();
      if (major) ctx.fillText(String(i / 5), c + x * 128, c + y * 128);
    }
  }

  // `rpm`, `nitro`: 0..1
  draw(rpm, nitro, boosting) {
    const key = `${Math.round(rpm * 300)}|${Math.round(nitro * 200)}|${boosting}`;
    const now = performance.now();
    if (key === this.last || now - this.drawn < 14) return; // 60 times a second is plenty
    this.last = key;
    this.drawn = now;
    const { ctx, middle: c } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.face, 0, 0);
    if (nitro > 0.004) this.#arc(ctx, 212, 0, nitro, 12, boosting ? '#c9f1ff' : '#1fc4ff');
    this.#arc(ctx, 186, 0, Math.min(rpm, RED_FROM), 20, '#f3f5fa');
    if (rpm > RED_FROM) this.#arc(ctx, 186, RED_FROM, Math.min(1, rpm), 20, '#ff2b20');
    const a = DIAL_FROM + DIAL_SWEEP * Math.min(1.01, rpm);
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 82, c + Math.sin(a) * 82);
    ctx.lineTo(c + Math.cos(a) * 200, c + Math.sin(a) * 200);
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#ff2b20';
    ctx.stroke();
  }
}

export class HudController {
  constructor() {
    this.elPos = document.getElementById('hud-pos');
    this.elTotal = document.getElementById('hud-total');
    this.elLap = document.getElementById('hud-lap');
    this.elLaps = document.getElementById('hud-laps');
    this.elTime = document.getElementById('hud-time');
    this.elLapTime = document.getElementById('hud-lap-time');
    this.elBestLap = document.getElementById('hud-best-lap');
    this.elSpeed = document.getElementById('hud-speed');
    this.elGear = document.getElementById('hud-gear');
    this.dial = new Dial(document.getElementById('hud-dial'));
    this.elDriftPill = document.getElementById('drift-pill');
    this.elDriftPts = document.getElementById('drift-pts');
    this.elWrongWay = document.getElementById('wrong-way');
    this.elBanner = document.getElementById('hud-banner');
    this.elStandings = document.getElementById('hud-standings');
    this.elTrackName = document.getElementById('hud-track-name');
    this.elSpeedLines = document.getElementById('speed-lines');
    this.boostLines = false; // if nothing else shows that a boost is on
    this.elImpactFlash = document.getElementById('impact-flash');
    this.minimap = new MinimapRenderer(document.getElementById('minimap-canvas'));
    this.bannerTimer = null;
    this.lastStandingsUpdate = 0;
    this.lastMinimapDraw = 0;
    this._prev = {};
  }

  _setText(key, el, val) {
    if (this._prev[key] !== val) {
      this._prev[key] = val;
      el.textContent = val;
    }
  }

  setTrack(track, totalLaps, totalRacers) {
    this.elTrackName.textContent = track.def.name;
    this.elLaps.textContent = `/${totalLaps}`;
    this.elTotal.textContent = `/${totalRacers}`;
    this.minimap.setTrack(track);
  }

  showBanner(text, variant = 'default', durationMs = 1700) {
    clearTimeout(this.bannerTimer);
    this.elBanner.textContent = text;
    this.elBanner.className = `hud-banner ${variant === 'boost' ? 'boost' : ''}`;
    this.bannerTimer = setTimeout(() => {
      this.elBanner.classList.add('hidden');
    }, durationMs);
  }

  flashImpact() {
    this.elImpactFlash.style.opacity = '1';
    setTimeout(() => {
      this.elImpactFlash.style.opacity = '0';
    }, 110);
  }

  update(player, racers, raceTime, traffic = []) {
    const kmh = Math.round(Math.abs(player.forwardSpeed) * 3.6);
    const maxKmh = Math.round(player.spec.topSpeed * 3.6);
    const ratio = Math.min(1, kmh / Math.max(1, maxKmh));
    this.gear = gearFor(ratio, this.gear);
    const gear = kmh < 5 ? 'N' : this.gear;
    const rpm = Math.min(1, Math.max(0.1, revsIn(this.gear, ratio)) + (player.boosting ? 0.03 : 0));

    this._setText('pos', this.elPos, String(player.rank));
    this._setText('lap', this.elLap, String(player.lap));
    this._setText('time', this.elTime, formatTime(raceTime));
    this._setText('lapTime', this.elLapTime, formatTime(Math.max(0, raceTime - player.lapStartTime)));
    this._setText('bestLap', this.elBestLap, formatTime(player.bestLap));

    this._setText('speed', this.elSpeed, String(kmh));
    this._setText('gear', this.elGear, String(gear));
    this.dial.draw(rpm, player.nitro / 100, player.boosting);

    this.elSpeedLines.classList.toggle('active', player.boosting ? this.boostLines : kmh > maxKmh * 0.98);
    this.elWrongWay.classList.toggle('hidden', !player.wrongWay);

    if (player.drifting && player.driftCombo > 5) {
      this.elDriftPill.classList.remove('hidden');
      this.elDriftPts.textContent = `+${player.driftCombo}`;
    } else {
      this.elDriftPill.classList.add('hidden');
    }

    // Minimap at ~30 Hz whatever the display's refresh rate
    const now = performance.now();
    if (now - this.lastMinimapDraw > 32) {
      this.lastMinimapDraw = now;
      this.minimap.draw(racers, traffic);
    }

    // Update live mini standings every 200ms (touching the DOM only when the order changed)
    if (now - this.lastStandingsUpdate > 200) {
      this.lastStandingsUpdate = now;
      const sorted = [...racers].sort((a, b) => a.rank - b.rank);
      const html = sorted
        .map((r) => {
          const hex = `#${r.color.toString(16).padStart(6, '0')}`;
          return `<div class="st-row ${r.isPlayer ? 'player' : ''}"><b>${r.rank}</b><i class="st-dot" style="background:${hex}"></i><span>${r.name}</span></div>`;
        })
        .join('');
      if (this._prev.standings !== html) {
        this._prev.standings = html;
        this.elStandings.innerHTML = html;
      }
    }
  }
}
