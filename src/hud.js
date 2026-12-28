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
    const pad = 18;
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
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Start line tick
    const s0 = this.samples[0];
    const [sx, sy] = this.toCanvas(s0.point.x, s0.point.z);
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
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
      ctx.arc(vx, vy, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = v.dirSign < 0 ? 'rgba(255,184,0,0.85)' : 'rgba(215,224,238,0.68)';
      ctx.fill();
    }

    // Cars (draw player on top)
    const ordered = [...racers].sort((a, b) => (a.isPlayer ? 1 : b.isPlayer ? -1 : 0));
    for (const r of ordered) {
      const [rx, ry] = this.toCanvas(r.pos.x, r.pos.z);
      ctx.beginPath();
      ctx.arc(rx, ry, r.isPlayer ? 5.2 : 3.8, 0, Math.PI * 2);
      ctx.fillStyle = r.isPlayer ? '#ff3b30' : `#${r.color.toString(16).padStart(6, '0')}`;
      ctx.fill();
      if (r.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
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
    this.elRpm = document.getElementById('hud-rpm-fill');
    this.elNitroFill = document.getElementById('hud-nitro-fill');
    this.elNitroPct = document.getElementById('hud-nitro-pct');
    this.elDriftPill = document.getElementById('drift-pill');
    this.elDriftPts = document.getElementById('drift-pts');
    this.elWrongWay = document.getElementById('wrong-way');
    this.elBanner = document.getElementById('hud-banner');
    this.elStandings = document.getElementById('hud-standings');
    this.elTrackName = document.getElementById('hud-track-name');
    this.elSpeedLines = document.getElementById('speed-lines');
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
    this.elTrackName.textContent = track.def.name.toUpperCase();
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
    const gear = kmh < 5 ? 'N' : Math.min(6, Math.max(1, Math.ceil((kmh / Math.max(1, maxKmh)) * 6)));
    const rpm = player.forwardSpeed < -1
      ? Math.min(1, Math.abs(player.forwardSpeed) / 18)
      : Math.min(1, ((ratio * 6) % 1) * 0.72 + ratio * 0.28 + (player.boosting ? 0.12 : 0));

    this._setText('pos', this.elPos, String(player.rank));
    this._setText('lap', this.elLap, String(player.lap));
    this._setText('time', this.elTime, formatTime(raceTime));
    this._setText('lapTime', this.elLapTime, formatTime(Math.max(0, raceTime - player.lapStartTime)));
    this._setText('bestLap', this.elBestLap, formatTime(player.bestLap));

    this._setText('speed', this.elSpeed, String(kmh));
    this._setText('gear', this.elGear, String(gear));
    const rpmPct = Math.round(rpm * 100);
    if (this._prev.rpm !== rpmPct) {
      this._prev.rpm = rpmPct;
      this.elRpm.style.width = `${rpmPct}%`;
    }

    const nitroPct = Math.round(player.nitro);
    if (this._prev.nitro !== nitroPct) {
      this._prev.nitro = nitroPct;
      this.elNitroFill.style.width = `${nitroPct}%`;
      this.elNitroPct.textContent = `${nitroPct}%`;
    }

    this.elSpeedLines.classList.toggle('active', player.boosting || kmh > maxKmh * 0.98);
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
          return `<div class="st-row ${r.isPlayer ? 'player' : ''}"><span class="st-dot" style="background:${hex}"></span><span>${r.rank}.</span><span>${r.name}</span></div>`;
        })
        .join('');
      if (this._prev.standings !== html) {
        this._prev.standings = html;
        this.elStandings.innerHTML = html;
      }
    }

    return { rpm, speedRatio: ratio };
  }
}
