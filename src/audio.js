// Warm, rich procedural Web Audio API engine & SFX synthesizer.
// Designed to sound like a smooth low-end GT sports car (never harsh/buzzy).

function makeSoftClipCurve(amount = 1.6) {
  const n = 512;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ready = false;

    this.oscFundamental = null;
    this.oscHarmonic = null;
    this.oscSub = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.rumbleLfo = null;
    this.rumbleGain = null;

    this.screechGain = null;
    this.screechFilter = null;

    this.nitroGain = null;
    this.nitroFilter = null;

    this.windGain = null;
    this.windFilter = null;

    this.noiseBuffer = null;
    this.lastImpactAt = 0;
    this.lastGear = 1;
    this.smoothedRpm = 0;
  }

  unlock() {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.34;
    this.master.connect(this.ctx.destination);

    // Pre-generate 2s pink-ish filtered noise buffer (much warmer than harsh white noise)
    const len = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.08) * 2.2));
    }

    // Engine chain: smooth sine + warm detuned triangles -> soft saturator -> warm lowpass
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(1.45);
    shaper.oversample = '2x';

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 0.7;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    // Deep fundamental purr
    this.oscFundamental = this.ctx.createOscillator();
    this.oscFundamental.type = 'triangle';
    this.oscFundamental.frequency.value = 48;

    // Subtle slightly-detuned harmonic for V6/V8 body
    this.oscHarmonic = this.ctx.createOscillator();
    this.oscHarmonic.type = 'sine';
    this.oscHarmonic.frequency.value = 96;

    // Warm sub chest rumble
    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 32;

    // Gentle exhaust pulse modulation
    this.rumbleLfo = this.ctx.createOscillator();
    this.rumbleLfo.type = 'sine';
    this.rumbleLfo.frequency.value = 18;
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.value = 2.6;
    this.rumbleLfo.connect(this.rumbleGain);
    this.rumbleGain.connect(this.oscFundamental.frequency);

    const g1 = this.ctx.createGain();
    g1.gain.value = 0.48;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.24;
    const g3 = this.ctx.createGain();
    g3.gain.value = 0.52;

    this.oscFundamental.connect(g1).connect(shaper);
    this.oscHarmonic.connect(g2).connect(shaper);
    this.oscSub.connect(g3).connect(shaper);
    shaper.connect(this.engineFilter).connect(this.engineGain).connect(this.master);

    this.oscFundamental.start();
    this.oscHarmonic.start();
    this.oscSub.start();
    this.rumbleLfo.start();

    // Soft tire scrub (pink noise, wide warm bandpass — no piercing screech)
    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;

    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 660;
    this.screechFilter.Q.value = 1.25;

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;

    screechSrc.connect(this.screechFilter).connect(this.screechGain).connect(this.master);
    screechSrc.start();

    // Smooth nitro rush (warm low-mid whoosh)
    const nitroSrc = this.ctx.createBufferSource();
    nitroSrc.buffer = this.noiseBuffer;
    nitroSrc.loop = true;

    this.nitroFilter = this.ctx.createBiquadFilter();
    this.nitroFilter.type = 'lowpass';
    this.nitroFilter.frequency.value = 460;
    this.nitroFilter.Q.value = 0.8;

    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 0;

    nitroSrc.connect(this.nitroFilter).connect(this.nitroGain).connect(this.master);
    nitroSrc.start();

    // Subtle speed air/wind ambience
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 300;
    this.windFilter.Q.value = 0.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
    windSrc.start();

    this.ready = true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  playShiftPop() {
    if (!this.ready || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  updateEngine({ active, speedRatio, rpm, throttle, driftIntensity, boosting, onCurb }) {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.1);
      this.screechGain.gain.setTargetAtTime(0, t, 0.08);
      this.nitroGain.gain.setTargetAtTime(0, t, 0.08);
      this.windGain.gain.setTargetAtTime(0, t, 0.1);
      return;
    }

    // Track virtual gear for crisp subtle upshift burble
    const gear = Math.min(6, Math.max(1, Math.ceil(speedRatio * 6)));
    if (gear > this.lastGear && speedRatio > 0.18 && throttle > 0.5) {
      this.playShiftPop();
    }
    this.lastGear = gear;

    // Smooth RPM transitions so audio never jumps abruptly
    this.smoothedRpm += (rpm - this.smoothedRpm) * 0.14;

    // Deep, warm pitch range (42–112 Hz fundamental = rich GT rumble, never mosquito whine!)
    const baseFreq = 42 + this.smoothedRpm * 52 + speedRatio * 24 + (boosting ? 14 : 0);
    this.oscFundamental.frequency.setTargetAtTime(baseFreq, t, 0.05);
    this.oscHarmonic.frequency.setTargetAtTime(baseFreq * 1.502, t, 0.05); // Warm fifth interval!
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.05);
    this.rumbleLfo.frequency.setTargetAtTime(14 + this.smoothedRpm * 16, t, 0.06);

    const cutoff = 185 + throttle * 160 + this.smoothedRpm * 240 + (boosting ? 190 : 0);
    this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.06);

    const idleHum = 0.048;
    const loadVol = idleHum + throttle * 0.065 + this.smoothedRpm * 0.032 + (onCurb ? Math.sin(t * 58) * 0.015 : 0);
    this.engineGain.gain.setTargetAtTime(loadVol, t, 0.055);

    // Subtle warm tire scrub during real drift
    const sVol = Math.min(0.068, driftIntensity * 0.068) * (speedRatio > 0.15 ? 1 : 0);
    this.screechGain.gain.setTargetAtTime(sVol, t, 0.06);
    this.screechFilter.frequency.setTargetAtTime(580 + speedRatio * 260, t, 0.08);

    // Smooth nitro rush
    this.nitroGain.gain.setTargetAtTime(boosting ? 0.16 : 0, t, 0.08);
    this.nitroFilter.frequency.setTargetAtTime(boosting ? 420 + speedRatio * 340 : 280, t, 0.08);

    // Subtle wind whoosh at high speed
    this.windGain.gain.setTargetAtTime(speedRatio * 0.07, t, 0.12);
    this.windFilter.frequency.setTargetAtTime(220 + speedRatio * 480, t, 0.1);
  }

  playBeep(finalGo = false) {
    if (!this.ready || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(finalGo ? 784 : 392, t);
    if (finalGo) {
      osc.frequency.exponentialRampToValueAtTime(1046.5, t + 0.18);
    }
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(finalGo ? 0.24 : 0.16, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (finalGo ? 0.42 : 0.19));
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + (finalGo ? 0.45 : 0.22));
  }

  playImpact(strength = 0.6) {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = performance.now();
    if (now - this.lastImpactAt < 130) return;
    this.lastImpactAt = now;

    const t = this.ctx.currentTime;
    const s = Math.min(1, Math.max(0.15, strength));

    // Punchy low thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 + s * 32, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.18);
    g.gain.setValueAtTime(0.32 * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.22);

    // Warm muffled bump noise
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 650 * s + 220;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.16 * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    n.connect(f).connect(ng).connect(this.master);
    n.start(t);
    n.stop(t + 0.14);
  }

  playLapChime(finalLap = false) {
    if (!this.ready || !this.ctx || this.muted) return;
    const notes = finalLap ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    const t0 = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = t0 + i * 0.08;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  playFinishFanfare(won = false) {
    if (!this.ready || !this.ctx || this.muted) return;
    const notes = won
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [440, 523.25, 659.25, 587.33];
    const t0 = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = t0 + i * 0.11;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.65);
    });
  }
}
