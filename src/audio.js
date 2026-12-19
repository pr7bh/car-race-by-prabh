// Realistic, high-energy procedural Web Audio GT racing engine & SFX synthesizer.
// Engineered with custom multi-cylinder PeriodicWaves, harmonic midrange presence
// (clear on BOTH phone/laptop speakers and headphones), DSG gearshift pops,
// exhaust overrun crackles, turbo spool, curb rumble strips, gravel, tire scrub,
// nitro afterburner, and a master compressor limiter.

function makeSoftClipCurve(amount = 2.2) {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

function createEngineWave(ctx, profile = 'v6') {
  // Fourier coefficients representing smoothed combustion exhaust pressure pulses
  // Strong 1st-4th harmonics + mild upper fizz = rich real engine, zero mosquito buzz
  const maps = {
    viper:   [0, 0.95, 0.68, 0.54, 0.34, 0.22, 0.16, 0.08, 0.05], // Twin-Turbo V6 bark
    apex911: [0, 0.85, 0.78, 0.66, 0.44, 0.28, 0.19, 0.11, 0.07], // Singing Flat-6 boxer
    valkyrie:[0, 1.00, 0.82, 0.48, 0.42, 0.20, 0.14, 0.09, 0.04], // Thunderous V8 rumble
  };
  const coeffs = maps[profile] || maps.viper;
  const real = new Float32Array(coeffs.length);
  const imag = new Float32Array(coeffs.length);
  for (let i = 1; i < coeffs.length; i++) {
    imag[i] = coeffs[i];
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.limiter = null;
    this.muted = false;
    this.ready = false;

    this.waves = {};
    this.activeCarId = null;

    this.oscA = null;
    this.oscB = null;
    this.oscSub = null;
    this.engineBodyEQ = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.rumbleLfo = null;
    this.rumbleDepth = null;

    this.intakeFilter = null;
    this.intakeGain = null;

    this.turboOsc = null;
    this.turboGain = null;

    this.tireFilterA = null;
    this.tireFilterB = null;
    this.tireGain = null;

    this.nitroFilter = null;
    this.nitroGain = null;

    this.roadFilter = null;
    this.roadGain = null;

    this.gravelFilter = null;
    this.gravelGain = null;

    this.noiseBuffer = null;
    this.lastImpactAt = 0;
    this.lastPopAt = 0;
    this.lastGear = 1;
    this.prevThrottle = 0;
    this.smoothedRpm = 0;
    this.activeState = false;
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
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Master limiter prevents distortion when nitro + engine + collisions stack
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 14;
    this.limiter.ratio.value = 6;
    this.limiter.attack.value = 0.004;
    this.limiter.release.value = 0.12;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.72;
    this.limiter.connect(this.master).connect(this.ctx.destination);

    // Pre-generate 2s warm pink-textured noise buffer
    const len = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.22) * 1.9));
    }

    // Custom multi-cylinder combustion waveforms per car
    this.waves = {
      viper: createEngineWave(this.ctx, 'viper'),
      apex911: createEngineWave(this.ctx, 'apex911'),
      valkyrie: createEngineWave(this.ctx, 'valkyrie'),
    };

    // --- ENGINE CORE (Dual Exhaust Banks + Harmonic Growl + Tube Saturator) ---
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(2.35);
    shaper.oversample = '2x';

    // Warm chest/midrange EQ boost so engine punches clearly on laptop & phone speakers!
    this.engineBodyEQ = this.ctx.createBiquadFilter();
    this.engineBodyEQ.type = 'peaking';
    this.engineBodyEQ.frequency.value = 410;
    this.engineBodyEQ.Q.value = 1.0;
    this.engineBodyEQ.gain.value = 6.5;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 720;
    this.engineFilter.Q.value = 1.1;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.oscA = this.ctx.createOscillator();
    this.oscA.setPeriodicWave(this.waves.viper);
    this.oscA.frequency.value = 78;

    this.oscB = this.ctx.createOscillator();
    this.oscB.setPeriodicWave(this.waves.viper);
    this.oscB.frequency.value = 156;

    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'triangle';
    this.oscSub.frequency.value = 39;

    // Slight uneven cylinder firing tremor
    this.rumbleLfo = this.ctx.createOscillator();
    this.rumbleLfo.type = 'sine';
    this.rumbleLfo.frequency.value = 21;
    this.rumbleDepth = this.ctx.createGain();
    this.rumbleDepth.gain.value = 3.2;
    this.rumbleLfo.connect(this.rumbleDepth);
    this.rumbleDepth.connect(this.oscA.frequency);

    const gA = this.ctx.createGain(); gA.gain.value = 0.62;
    const gB = this.ctx.createGain(); gB.gain.value = 0.34;
    const gSub = this.ctx.createGain(); gSub.gain.value = 0.42;

    this.oscA.connect(gA).connect(shaper);
    this.oscB.connect(gB).connect(shaper);
    this.oscSub.connect(gSub).connect(shaper);
    shaper.connect(this.engineBodyEQ).connect(this.engineFilter).connect(this.engineGain).connect(this.limiter);

    this.oscA.start();
    this.oscB.start();
    this.oscSub.start();
    this.rumbleLfo.start();

    // --- INTAKE / EXHAUST AIR GROWL ---
    const intakeSrc = this.ctx.createBufferSource();
    intakeSrc.buffer = this.noiseBuffer;
    intakeSrc.loop = true;
    this.intakeFilter = this.ctx.createBiquadFilter();
    this.intakeFilter.type = 'bandpass';
    this.intakeFilter.frequency.value = 540;
    this.intakeFilter.Q.value = 1.4;
    this.intakeGain = this.ctx.createGain();
    this.intakeGain.gain.value = 0;
    intakeSrc.connect(this.intakeFilter).connect(this.intakeGain).connect(this.limiter);
    intakeSrc.start();

    // --- SUBTLE TURBO SPOOL ---
    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1200;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain).connect(this.limiter);
    this.turboOsc.start();

    // --- REALISTIC TIRE SCRUB / DRIFT ---
    const tireSrc = this.ctx.createBufferSource();
    tireSrc.buffer = this.noiseBuffer;
    tireSrc.loop = true;
    this.tireFilterA = this.ctx.createBiquadFilter();
    this.tireFilterA.type = 'bandpass';
    this.tireFilterA.frequency.value = 980;
    this.tireFilterA.Q.value = 3.2;
    this.tireFilterB = this.ctx.createBiquadFilter();
    this.tireFilterB.type = 'bandpass';
    this.tireFilterB.frequency.value = 1680;
    this.tireFilterB.Q.value = 4.0;
    this.tireGain = this.ctx.createGain();
    this.tireGain.gain.value = 0;
    tireSrc.connect(this.tireFilterA).connect(this.tireGain);
    tireSrc.connect(this.tireFilterB).connect(this.tireGain);
    this.tireGain.connect(this.limiter);
    tireSrc.start();

    // --- NITRO AFTERBURNER ROAR ---
    const nitroSrc = this.ctx.createBufferSource();
    nitroSrc.buffer = this.noiseBuffer;
    nitroSrc.loop = true;
    this.nitroFilter = this.ctx.createBiquadFilter();
    this.nitroFilter.type = 'bandpass';
    this.nitroFilter.frequency.value = 480;
    this.nitroFilter.Q.value = 0.7;
    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 0;
    nitroSrc.connect(this.nitroFilter).connect(this.nitroGain).connect(this.limiter);
    nitroSrc.start();

    // --- ROAD / WIND RUSH ---
    const roadSrc = this.ctx.createBufferSource();
    roadSrc.buffer = this.noiseBuffer;
    roadSrc.loop = true;
    this.roadFilter = this.ctx.createBiquadFilter();
    this.roadFilter.type = 'lowpass';
    this.roadFilter.frequency.value = 340;
    this.roadGain = this.ctx.createGain();
    this.roadGain.gain.value = 0;
    roadSrc.connect(this.roadFilter).connect(this.roadGain).connect(this.limiter);
    roadSrc.start();

    // --- GRAVEL / OFF-ROAD CRUNCH ---
    const gravSrc = this.ctx.createBufferSource();
    gravSrc.buffer = this.noiseBuffer;
    gravSrc.loop = true;
    this.gravelFilter = this.ctx.createBiquadFilter();
    this.gravelFilter.type = 'bandpass';
    this.gravelFilter.frequency.value = 1100;
    this.gravelFilter.Q.value = 0.9;
    this.gravelGain = this.ctx.createGain();
    this.gravelGain.gain.value = 0;
    gravSrc.connect(this.gravelFilter).connect(this.gravelGain).connect(this.limiter);
    gravSrc.start();

    this.activeCarId = 'viper';
    this.ready = true;
  }

  setCarProfile(carId) {
    if (!this.ready || !this.waves[carId] || this.activeCarId === carId) return;
    this.activeCarId = carId;
    this.oscA.setPeriodicWave(this.waves[carId]);
    this.oscB.setPeriodicWave(this.waves[carId]);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  playShiftBrap() {
    if (!this.ready || !this.ctx || this.muted || !this.activeState) return;
    const t = this.ctx.currentTime;
    // Crisp dual-clutch exhaust "brap/pop"
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.09);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g).connect(this.limiter);
    osc.start(t);
    osc.stop(t + 0.12);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 620;
    f.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.2, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    n.connect(f).connect(ng).connect(this.limiter);
    n.start(t);
    n.stop(t + 0.09);
  }

  playExhaustPop() {
    if (!this.ready || !this.ctx || this.muted || !this.activeState) return;
    const now = performance.now();
    if (now - this.lastPopAt < 180) return;
    this.lastPopAt = now;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 920 + Math.random() * 520;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    n.connect(f).connect(g).connect(this.limiter);
    n.start(t);
    n.stop(t + 0.07);
  }

  silenceCar() {
    this.activeState = false;
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.06);
    this.intakeGain.gain.setTargetAtTime(0, t, 0.06);
    this.turboGain.gain.setTargetAtTime(0, t, 0.06);
    this.tireGain.gain.setTargetAtTime(0, t, 0.06);
    this.nitroGain.gain.setTargetAtTime(0, t, 0.06);
    this.roadGain.gain.setTargetAtTime(0, t, 0.06);
    this.gravelGain.gain.setTargetAtTime(0, t, 0.06);
  }

  updateEngine({ active, speedRatio, rpm, throttle, driftIntensity, boosting, onCurb, offRoad = false, carId = 'viper' }) {
    if (!this.ready || !this.ctx) return;
    if (!active) {
      this.silenceCar();
      return;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    this.activeState = true;
    this.setCarProfile(carId);
    const t = this.ctx.currentTime;

    // Virtual 6-speed gear shifts -> crisp DSG upshift brap & exhaust overrun pop!
    const gear = Math.min(6, Math.max(1, Math.ceil(speedRatio * 6)));
    if (gear > this.lastGear && speedRatio > 0.16 && throttle > 0.4) {
      this.playShiftBrap();
    }
    if (this.prevThrottle > 0.65 && throttle < 0.15 && speedRatio > 0.35) {
      this.playExhaustPop();
    }
    this.lastGear = gear;
    this.prevThrottle = throttle;

    // Smooth RPM inertia
    this.smoothedRpm += (rpm - this.smoothedRpm) * 0.18;

    // Car-specific tuning (pitch range sits right in audible laptop/phone speaker sweet spot!)
    const baseIdle = carId === 'valkyrie' ? 68 : carId === 'apex911' ? 88 : 78;
    const revSpan = carId === 'valkyrie' ? 118 : carId === 'apex911' ? 152 : 134;
    const secondMult = carId === 'valkyrie' ? 1.503 : carId === 'apex911' ? 2.008 : 1.994;

    const fBase = baseIdle + this.smoothedRpm * revSpan + speedRatio * 28 + (boosting ? 26 : 0);
    this.oscA.frequency.setTargetAtTime(fBase, t, 0.035);
    this.oscB.frequency.setTargetAtTime(fBase * secondMult, t, 0.035);
    this.oscSub.frequency.setTargetAtTime(fBase * 0.5, t, 0.035);
    this.rumbleLfo.frequency.setTargetAtTime(16 + this.smoothedRpm * 22, t, 0.05);

    // Filter opens dramatically on full throttle for visceral acceleration roar!
    const cutoff = 560 + throttle * 680 + this.smoothedRpm * 980 + (boosting ? 650 : 0);
    this.engineFilter.frequency.setTargetAtTime(cutoff, t, 0.04);

    // Curb rumble strip rapid thump
    const curbPulse = onCurb && speedRatio > 0.08 ? Math.sin(t * 72) * 0.055 : 0;

    // Strong, exciting, balanced engine loudness
    const eVol = 0.18 + throttle * 0.22 + this.smoothedRpm * 0.12 + (boosting ? 0.08 : 0) + curbPulse;
    this.engineGain.gain.setTargetAtTime(Math.max(0.06, eVol), t, 0.04);

    // Throaty induction intake air roar
    this.intakeFilter.frequency.setTargetAtTime(380 + this.smoothedRpm * 860 + throttle * 300, t, 0.05);
    this.intakeGain.gain.setTargetAtTime(throttle * (0.09 + this.smoothedRpm * 0.09) + (boosting ? 0.07 : 0), t, 0.05);

    // Silky turbo spool shimmer under boost/full throttle
    const spoolLevel = Math.max(0, (throttle * 0.55 + (boosting ? 0.65 : 0)) * speedRatio);
    this.turboOsc.frequency.setTargetAtTime(1050 + this.smoothedRpm * 1350 + (boosting ? 500 : 0), t, 0.07);
    this.turboGain.gain.setTargetAtTime(spoolLevel * (carId === 'valkyrie' ? 0.015 : 0.032), t, 0.08);

    // Realistic tire slip/drift scrub
    const slideVol = Math.min(0.24, driftIntensity * 0.24) * (speedRatio > 0.12 ? 1 : 0);
    this.tireGain.gain.setTargetAtTime(slideVol, t, 0.04);
    this.tireFilterA.frequency.setTargetAtTime(860 + speedRatio * 340, t, 0.06);
    this.tireFilterB.frequency.setTargetAtTime(1520 + speedRatio * 480, t, 0.06);

    // Nitro afterburner jet roar
    this.nitroFilter.frequency.setTargetAtTime(boosting ? 460 + speedRatio * 560 : 280, t, 0.06);
    this.nitroGain.gain.setTargetAtTime(boosting ? 0.34 : 0, t, 0.06);

    // Rolling road & speed wind rush
    this.roadFilter.frequency.setTargetAtTime(220 + speedRatio * 680, t, 0.08);
    this.roadGain.gain.setTargetAtTime(speedRatio * 0.16, t, 0.08);

    // Off-road gravel crunch
    this.gravelGain.gain.setTargetAtTime(offRoad && speedRatio > 0.06 ? Math.min(0.22, speedRatio * 0.28) : 0, t, 0.05);
  }

  playBeep(finalGo = false) {
    if (!this.ready || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(finalGo ? 880 : 440, t);
    if (finalGo) {
      osc.frequency.exponentialRampToValueAtTime(1174, t + 0.2);
    }
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(finalGo ? 0.28 : 0.18, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (finalGo ? 0.42 : 0.18));
    osc.connect(gain).connect(this.limiter);
    osc.start(t);
    osc.stop(t + (finalGo ? 0.46 : 0.2));
  }

  playImpact(strength = 0.6, isHeavy = false) {
    if (!this.ready || !this.ctx || this.muted || !this.activeState) return;
    const now = performance.now();
    if (now - this.lastImpactAt < 110) return;
    this.lastImpactAt = now;

    const t = this.ctx.currentTime;
    const s = Math.min(1, Math.max(0.2, strength));

    // Heavy body thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isHeavy ? 175 : 145 + s * 45, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + (isHeavy ? 0.32 : 0.2));
    g.gain.setValueAtTime((isHeavy ? 0.56 : 0.42) * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.34 : 0.22));
    osc.connect(g).connect(this.limiter);
    osc.start(t);
    osc.stop(t + 0.36);

    // Metallic crunch & debris shatter burst on heavy crashes
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = isHeavy ? 1450 : 950 * s + 380;
    f.Q.value = isHeavy ? 0.85 : 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime((isHeavy ? 0.44 : 0.28) * s, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.28 : 0.14));
    n.connect(f).connect(ng).connect(this.limiter);
    n.start(t);
    n.stop(t + 0.3);
  }

  playLapChime(finalLap = false) {
    if (!this.ready || !this.ctx || this.muted) return;
    const notes = finalLap ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    const t0 = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = t0 + i * 0.08;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(g).connect(this.limiter);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  playFinishFanfare(won = false) {
    if (!this.ready || !this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    if (won) {
      // Grand-Prix Champion brassy triad fanfare + rising stadium crowd cheer swell!
      const melody = [
        [523.25, 0.00, 0.16],
        [659.25, 0.12, 0.16],
        [783.99, 0.24, 0.18],
        [1046.5, 0.38, 0.65],
        [1318.5, 0.56, 0.90],
      ];
      melody.forEach(([freq, delay, dur]) => {
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc2.type = 'sine';
        osc.frequency.value = freq;
        osc2.frequency.value = freq * 1.5;
        const t = t0 + delay;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.24, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        const subG = this.ctx.createGain();
        subG.gain.value = 0.25;
        osc.connect(g);
        osc2.connect(subG).connect(g);
        g.connect(this.limiter);
        osc.start(t);
        osc2.start(t);
        osc.stop(t + dur + 0.05);
        osc2.stop(t + dur + 0.05);
      });

      // Stadium crowd cheer swell (bandpassed pink noise)
      const cheer = this.ctx.createBufferSource();
      cheer.buffer = this.noiseBuffer;
      cheer.loop = true;
      const cf = this.ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.setValueAtTime(750, t0);
      cf.frequency.linearRampToValueAtTime(1180, t0 + 0.8);
      cf.frequency.linearRampToValueAtTime(820, t0 + 2.6);
      cf.Q.value = 0.85;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.001, t0);
      cg.gain.linearRampToValueAtTime(0.22, t0 + 0.35);
      cg.gain.exponentialRampToValueAtTime(0.001, t0 + 2.8);
      cheer.connect(cf).connect(cg).connect(this.limiter);
      cheer.start(t0);
      cheer.stop(t0 + 2.9);
      return;
    }

    const notes = [440, 523.25, 659.25, 587.33];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = t0 + i * 0.11;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
      osc.connect(g).connect(this.limiter);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }
}
