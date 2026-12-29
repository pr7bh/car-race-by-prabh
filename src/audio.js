import { EFFECTS, EFFECTS_URL, ENGINES, MENU_SOUNDS, MENU_URL, SLOWMO_SOUNDS, SLOWMO_URL, STORM_SOUNDS, STORM_URL } from './audio-bank.js';
import { gearFor, revsIn } from './gearbox.js';
import { Music } from './music.js';

// Sound built from recordings of real cars, tires, crashes and crowds. An engine is a row of short
// loops recorded at different engine speeds: the two closest to the current speed play together,
// slightly sped up or slowed down to hit the exact pitch.

const SHIFT_TIME = 0.12;
const MIN_GEAR_TIME = 0.42; // a gear stays in at least this long, the limiter bridges the gap
const PASS_PEAK = 1.55; // seconds into the "pass" recording at which the car is right beside you
const HEARING_RANGE = 75; // how far away rivals can be heard
const MASTER_LEVEL = 0.9;
const MENU_LEVELS = { move: 0.6, choose: 0.7, back: 0.7, start: 0.55 };
const THUNDER_LEVELS = [1, 0.85, 0.6]; // close to far away
const MUFFLED = 420; // Hz, only what is lower than this is left in slow motion
const CLEAR = 0.42; // of the sample rate, otherwise. The filter starts to ring if this comes close to a half.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (x, lo, hi) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

// Let a parameter glide to a value. Tiny changes are skipped, which saves thousands of calls a second.
function glide(param, value, tau, time) {
  const last = param.goal;
  if (last !== undefined && value !== 0 && Math.abs(value - last) < 0.0015 * Math.max(1, Math.abs(last))) return;
  if (last === value) return;
  param.goal = value;
  param.setTargetAtTime(value, time, tau);
}

function download(url) {
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(`${r.status} for ${url}`);
    return r.arrayBuffer();
  });
}

// Needs no permission to play sound, unlike the context that will play it
const decode = (file) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(file);
const sorry = (err) => console.warn('Sound not available:', err.message);

// Engine speed and gear changes derived from the car's speed. `rpm` runs from 0 to 1 (redline).
class Drivetrain {
  constructor(idle) {
    this.idle = idle;
    this.reset();
  }

  reset() {
    this.rpm = this.idle;
    this.gear = 1;
    this.load = 0;
    this.shiftTimer = 0;
    this.sinceShift = 1;
  }

  // Returns 1 on an upshift, -1 on a downshift
  update(dt, ratio, throttle, inGear, boosting = false) {
    let shifted = 0;
    let load = throttle;
    if (!inGear) {
      // Clutch down: the engine spins up freely and bounces off the limiter
      const target = throttle > 0 ? 0.86 : this.idle;
      const rate = throttle > 0 ? 6 : 2.6;
      this.rpm += (target - this.rpm) * (1 - Math.exp(-rate * dt));
      if (this.rpm > 0.82) this.rpm -= 0.09;
      this.gear = 1;
    } else {
      this.sinceShift += dt;
      const gear = this.sinceShift < MIN_GEAR_TIME ? this.gear : gearFor(ratio, this.gear);
      shifted = Math.sign(gear - this.gear);
      this.gear = gear;
      if (shifted) {
        this.shiftTimer = SHIFT_TIME;
        this.sinceShift = 0;
      }
      // Pulling away, the clutch slips and keeps the revs up
      const slip = throttle * 0.55 * (1 - smoothstep(ratio, 0.03, 0.15));
      const target = clamp(Math.max(this.idle, revsIn(gear, ratio), slip) + (boosting ? 0.03 : 0), 0, 1.03);
      this.rpm += (target - this.rpm) * (1 - Math.exp(-(this.shiftTimer > 0 ? 16 : 24) * dt));
      if (this.shiftTimer > 0) {
        this.shiftTimer -= dt;
        load = 0.1;
      }
    }
    this.load += (load - this.load) * (1 - Math.exp(-(load > this.load ? 22 : 13) * dt));
    return shifted;
  }
}

// All loops of one engine recording, playing silently until they are needed
class EngineVoice {
  constructor(ctx, buffer, loops, output, step = 1) {
    this.redline = loops[loops.length - 1][0];
    this.drive = new Drivetrain((loops[0][0] / this.redline) * 0.98);
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 2000;
    this.tone.Q.value = 0.3;
    this.level = ctx.createGain();
    this.level.gain.value = 0;
    this.pan = ctx.createStereoPanner?.() ?? null;
    this.tone.connect(this.level);
    if (this.pan) this.level.connect(this.pan).connect(output);
    else this.level.connect(output);

    this.loops = loops.filter((_, i) => (loops.length - 1 - i) % step === 0 || i === 0).map(([hz, start, length]) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = start;
      source.loopEnd = start + length;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(this.tone);
      source.start(0, start + Math.random() * length);
      return { hz, source, gain: gain.gain };
    });
    this.wobble = Math.random() * 10;
  }

  // `volume` 0..1, `pitch`: extra factor for the Doppler effect
  update(time, volume, pitch = 1, pan = 0) {
    const { rpm, load } = this.drive;
    // No engine runs perfectly evenly
    const drift = 1 + 0.004 * Math.sin(time * 5.1 + this.wobble) + 0.003 * Math.sin(time * 13.7 + this.wobble * 3);
    const hz = Math.max(0.05, rpm) * this.redline * drift;
    let i = 0;
    while (i < this.loops.length - 2 && hz > this.loops[i + 1].hz) i++;
    const a = this.loops[i];
    const b = this.loops[i + 1];
    const mix = smoothstep(Math.log(hz / a.hz) / Math.log(b.hz / a.hz), 0.25, 0.75);
    for (const loop of this.loops) {
      const share = loop === a ? Math.cos((mix * Math.PI) / 2) : loop === b ? Math.sin((mix * Math.PI) / 2) : 0;
      glide(loop.gain, share < 0.001 ? 0 : share, 0.02, time);
      if (share > 0) glide(loop.source.playbackRate, (hz / loop.hz) * pitch, 0.015, time);
    }
    // Off the throttle an engine gets quieter and duller
    glide(this.tone.frequency, lerp(1300, 9500, load) * lerp(0.6, 1.25, rpm), 0.04, time);
    glide(this.level.gain, volume * lerp(0.42, 1, load) * lerp(0.6, 1, Math.min(1, rpm)), 0.035, time);
    if (this.pan) glide(this.pan.pan, pan, 0.06, time);
  }

  silence(time, tau) {
    glide(this.level.gain, 0, tau, time);
  }
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.music = new Music();
    this.files = null; // downloads in progress, by name
    this.effects = null; // decoded effects
    this.menuSounds = null; // decoded sounds of the menus
    this.stormSounds = null; // decoded rain and thunder
    this.slowmoSounds = null;
    this.pace = 1; // how fast time goes by
    this.deep = 1; // and what that does to the pitch
    this.click = 0; // which of the four clicks of a moving highlight was last
    this.engines = {}; // decoded engines by car id
    this.voices = new Map(); // racer -> EngineVoice
    this.loops = {};
    this.shots = new Set(); // one-time sounds that are still ringing
    this.active = false;
    this.lastImpactAt = -1;
    this.lastBumpAt = -1;
    this.lastScreechAt = -10;
    this.lastBoostAt = -10;
    this.wasDrifting = 0;
    this.lastThrottle = 0;
    this.passedAt = new WeakMap();

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.ctx.suspend().catch(() => {});
        this.music.pause();
      } else {
        this.ctx.resume().catch(() => {});
        this.music.resume();
      }
    });
  }

  // Download everything in the background. Until it arrives the game is simply quiet.
  preload() {
    if (this.files) return;
    this.files = { effects: download(EFFECTS_URL), slowmo: download(SLOWMO_URL) };
    for (const id in ENGINES) this.files[id] = download(ENGINES[id].url);
    for (const name in this.files) this.files[name].catch(sorry);
    // Decoded right away, so that even the first click can be heard
    download(MENU_URL).then(decode).then((buffer) => { this.menuSounds = buffer; }, sorry);
  }

  // Called for a circuit in the rain
  preloadStorm() {
    this.storm ??= download(STORM_URL).then(decode).then((buffer) => { this.stormSounds = buffer; }, sorry);
  }

  // Browsers only allow sound after a click, tap or key press
  unlock(ctx = null) {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume().catch(() => {});
      this.music.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!ctx && !AudioCtx) return;
    this.ctx = ctx ?? new AudioCtx();
    if (!ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    // Keeps crashes, engines and tires from distorting when they all come together
    this.output = this.ctx.createDynamicsCompressor();
    this.output.threshold.value = -9;
    this.output.knee.value = 8;
    this.output.ratio.value = 9;
    this.output.attack.value = 0.004;
    this.output.release.value = 0.16;
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : MASTER_LEVEL;
    this.veil = this.ctx.createBiquadFilter(); // muffles everything in slow motion
    this.veil.type = 'lowpass';
    this.veil.Q.value = 0.4;
    this.veil.frequency.value = this.ctx.sampleRate * CLEAR;
    this.output.connect(this.master).connect(this.veil).connect(this.ctx.destination);
    this.music.connect(this.ctx, this.master);

    this.preload();
    this.ready = Promise.allSettled(
      Object.entries(this.files).map(async ([name, file]) => {
        const buffer = await this.ctx.decodeAudioData(await file);
        if (name === 'slowmo') {
          this.slowmoSounds = buffer;
        } else if (name === 'effects') {
          this.effects = buffer;
          for (const loop of ['skid', 'nitroLoop', 'curb', 'gravel', 'wind', 'crowd']) this.#startLoop(loop);
        } else {
          this.engines[name] = buffer;
        }
      })
    );
  }

  setMuted(muted) {
    this.muted = muted;
    this.music.setMuted(muted);
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, this.ctx.currentTime, 0.03);
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  #startLoop(name, buffer = this.effects, [start, length] = EFFECTS[name]) {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = start + length;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(this.output);
    source.start(0, start);
    this.loops[name] = { gain: gain.gain, rate: source.playbackRate };
  }

  #loop(name, volume, tau = 0.06, rate = 1) {
    const loop = this.loops[name];
    if (!loop) return;
    const t = this.ctx.currentTime;
    glide(loop.gain, volume < 0.002 ? 0 : volume, tau, t);
    if (volume > 0) glide(loop.rate, rate * this.deep, 0.08, t);
  }

  // Play a recording once
  #play(name, volume, options, buffer = this.effects, part = EFFECTS[name]) {
    if (!buffer || this.muted) return;
    const rate = options?.rate ?? 1;
    const { source, gain } = this.#shot(buffer, part, volume, { ...options, rate: rate * this.deep });
    const shot = { gain, speed: source.playbackRate, rate };
    this.shots.add(shot);
    source.onended = () => this.shots.delete(shot);
  }

  #shot(buffer, [start, length], volume, { rate = 1, delay = 0, from = 0, pan = 0, panTo = pan, panTime = 0 } = {}) {
    const t = this.ctx.currentTime + delay;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    if ((pan || panTo) && this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, t);
      if (panTime) panner.pan.linearRampToValueAtTime(panTo, t + panTime);
      gain.connect(panner).connect(this.output);
    } else {
      gain.connect(this.output);
    }
    source.start(t, start + from, length - from);
    return { source, gain: gain.gain };
  }

  // Unburnt fuel banging in the hot exhaust
  #backfire(count, volume) {
    let delay = 0.02;
    for (let i = 0; i < count; i++) {
      this.#play(`pop${Math.floor(Math.random() * 4)}`, volume * (0.45 + Math.random() * 0.55), { rate: 0.75 + Math.random() * 0.45, delay });
      delay += 0.05 + Math.random() * 0.13;
    }
  }

  #voiceFor(racer) {
    let voice = this.voices.get(racer);
    if (!voice || voice.carId !== racer.spec.id) {
      const buffer = this.engines[racer.spec.id];
      if (!buffer) return null;
      voice = new EngineVoice(this.ctx, buffer, ENGINES[racer.spec.id].loops, this.output, racer.isPlayer ? 1 : 2);
      voice.carId = racer.spec.id;
      this.voices.set(racer, voice);
    }
    return voice;
  }

  // Cars change between races: free the engines nobody drives any more
  #dropOldVoices(racers) {
    for (const [racer, voice] of this.voices) {
      if (racers.includes(racer) && voice.carId === racer.spec.id) continue;
      const t = this.ctx.currentTime;
      voice.silence(t, 0.05);
      for (const loop of voice.loops) loop.source.stop(t + 0.4);
      setTimeout(() => (voice.pan ?? voice.level).disconnect(), 600);
      this.voices.delete(racer);
    }
  }

  // Called every frame on the grid and while racing.
  // `racing`: cars are in gear, `crowd`: 0..1, how close the grandstands at the start line are, `rain`: 0..1
  update(dt, { racing, player, throttle, racers, traffic, camera, crowd, rain = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.active = true;
    if (this.voices.size) this.#dropOldVoices(racers);

    // Where the listener is and which way is right
    const m = camera.matrixWorld.elements;
    const right = { x: m[0], z: m[2] };
    const ear = { x: m[12], z: m[14] };
    const speed = Math.abs(player.forwardSpeed);
    const ratio = speed / player.spec.topSpeed;

    const voice = this.#voiceFor(player);
    if (voice) {
      const { drive } = voice;
      const shifted = drive.update(dt, ratio, throttle, racing, player.boosting);
      voice.update(t, racing ? 0.75 : 0.5, this.deep);
      if (shifted > 0 && throttle > 0.4) this.#backfire(1, 0.4);
      if (racing && this.lastThrottle > 0.6 && throttle < 0.15 && drive.rpm > 0.6) this.#backfire(2 + Math.floor(Math.random() * 3), 0.45);
      if (!racing && this.lastThrottle > 0.6 && throttle < 0.15 && drive.rpm > 0.6) this.#backfire(2, 0.35);
    }
    this.lastThrottle = throttle;

    racers.forEach((r, i) => {
      if (r === player) return;
      const other = this.#voiceFor(r);
      if (!other) return;
      const dx = r.pos.x - ear.x;
      const dz = r.pos.z - ear.z;
      const distance = Math.max(1, Math.hypot(dx, dz));
      const pace = r.forwardSpeed;
      // On the grid everybody plays with the throttle
      const blip = Math.sin(t * 1.9 + i * 2.4) + Math.sin(t * 3.3 + i * 4.1) > 0.75 ? 1 : 0;
      const pushing = pace > (other.lastPace ?? 0) - 2 * dt ? 1 : 0.15;
      other.lastPace = pace;
      other.drive.update(dt, Math.abs(pace) / r.spec.topSpeed, racing ? pushing : blip, racing);
      const near = 1 - smoothstep(distance, HEARING_RANGE * 0.4, HEARING_RANGE);
      // Approaching cars sound higher, departing cars lower
      const away = ((Math.sin(r.yaw) * pace - Math.sin(player.yaw) * player.forwardSpeed) * dx + (Math.cos(r.yaw) * pace - Math.cos(player.yaw) * player.forwardSpeed) * dz) / distance;
      const doppler = clamp(343 / (343 + away), 0.82, 1.22);
      const pan = clamp((dx * right.x + dz * right.z) / distance, -1, 1) * 0.8;
      other.update(t, (0.55 * near) / (1 + (distance / 13) ** 2), doppler * this.deep, pan);
    });

    if (racing) {
      // Tires
      const slide = player.offRoad || speed < 6 ? 0 : player.driftIntensity;
      this.#loop('skid', smoothstep(slide, 0.1, 0.9) * 0.5, 0.05, 0.86 + ratio * 0.22);
      if (slide > 0.45 && this.wasDrifting <= 0.45 && t - this.lastScreechAt > 2.2) {
        this.lastScreechAt = t;
        this.#play('screech', 0.3, { rate: 0.92 + Math.random() * 0.16 });
      }
      this.wasDrifting = slide;
      this.#loop('curb', player.onCurb && speed > 5 ? 0.75 * smoothstep(ratio, 0.05, 0.6) : 0, 0.03, 0.65 + ratio * 0.75);
      this.#loop('gravel', player.offRoad && speed > 2 ? 0.75 * smoothstep(ratio, 0, 0.4) : 0, 0.06, 0.75 + ratio * 0.5);
      // Air
      this.#loop('wind', 0.42 * ratio * ratio, 0.15, 0.8 + ratio * 0.35);
      if (player.boosting) {
        // The boost can flicker when the bottle is almost empty
        if (t - this.lastBoostAt > 0.8) {
          this.#play('nitro', 0.7);
          this.#play('pop1', 0.9, { rate: 0.36 }); // a bang you can feel
        }
        this.lastBoostAt = t;
      }
      this.#loop('nitroLoop', player.boosting ? 0.42 : 0, player.boosting ? 0.25 : 0.12, 0.95 + ratio * 0.2);
      this.#passTraffic(player, traffic, t);
    }
    this.#loop('crowd', (racing ? 0.32 : 0.3) * crowd, 0.5);
    if (this.stormSounds && !this.loops.rain) this.#startLoop('rain', this.stormSounds, STORM_SOUNDS.rain);
    this.#loop('rain', 0.5 * rain, 0.5);
  }

  // `kind`: 0 (right behind the houses) to 2 (far away)
  playThunder(kind, pan = 0) {
    if (!this.ctx || !this.active) return;
    this.#play('thunder', THUNDER_LEVELS[kind], { rate: 0.92 + Math.random() * 0.14, pan }, this.stormSounds, STORM_SOUNDS[`thunder${kind}`]);
  }

  // Everyday traffic is only heard when it rushes past. The sound starts early enough
  // for its loudest moment to match the moment of passing.
  #passTraffic(player, traffic, t) {
    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    for (const v of traffic) {
      const dx = v.pos.x - player.pos.x;
      const dz = v.pos.z - player.pos.z;
      const ahead = dx * fx + dz * fz;
      if (ahead < 0 || ahead > 130) continue;
      const side = -dx * fz + dz * fx; // > 0: on the right
      if (Math.abs(side) > 11 || t - (this.passedAt.get(v) ?? -10) < 5) continue;
      const along = v.wrecked ? 0 : (v.speed || 0) * (Math.sin(v.yaw) * fx + Math.cos(v.yaw) * fz);
      const closing = player.forwardSpeed - along;
      if (closing < 12) continue;
      const rate = clamp(0.75 + closing / 90, 0.8, 1.6);
      if (ahead / closing > PASS_PEAK / rate) continue;
      this.passedAt.set(v, t);
      const pan = clamp(side / 4, -1, 1) * 0.75;
      this.#play('pass', 1 * (1 - Math.abs(side) / 16), { rate, pan: pan * 0.25, panTo: pan, panTime: PASS_PEAK / rate });
    }
  }

  // Slow motion: 1 is normal speed. Everything gets deep and muffled.
  setPace(pace) {
    if (!this.ctx || pace === this.pace) return;
    this.pace = pace;
    this.deep = 0.38 + 0.62 * pace;
    const t = this.ctx.currentTime;
    glide(this.veil.frequency, MUFFLED * ((this.ctx.sampleRate * CLEAR) / MUFFLED) ** pace, 0.05, t);
    for (const { speed, rate } of this.shots) glide(speed, rate * this.deep, 0.05, t);
  }

  // Time slows down with a boom, and comes back with a whoosh after `length` seconds
  playSlowdown(length) {
    if (!this.ctx || !this.slowmoSounds || this.muted) return;
    this.#shot(this.slowmoSounds, SLOWMO_SOUNDS.boom, 0.9);
    this.#shot(this.slowmoSounds, SLOWMO_SOUNDS.whoosh, 0.5, { delay: Math.max(0, length - 0.66) });
  }

  // Everything but the music off, for menus, pause and replay. `ringing`: sounds that play once may go on.
  silence(tau = 0.08, ringing = false) {
    this.active = false;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const voice of this.voices.values()) {
      voice.silence(t, tau);
      voice.drive.reset();
    }
    this.loops.crowd?.gain.cancelScheduledValues(t);
    for (const name in this.loops) this.#loop(name, 0, tau);
    if (!ringing) for (const { gain } of this.shots) gain.setTargetAtTime(0, t, 0.15);
    this.wasDrifting = 0;
    this.lastThrottle = 0;
  }

  // Sounds of the menus: 'move', 'choose', 'back' or 'start'. A choice often leads to `silence`, but they ring out.
  playMenu(name) {
    if (!this.ctx || !this.menuSounds || this.muted) return;
    let sound = name;
    if (name === 'move') {
      this.click = (this.click + 1 + Math.floor(Math.random() * 3)) % 4; // never the same one twice in a row
      sound = `move${this.click}`;
    }
    this.#shot(this.menuSounds, MENU_SOUNDS[sound], MENU_LEVELS[name], { rate: 0.97 + Math.random() * 0.06 });
  }

  // A car rushes past from left to right while the screen changes
  playSweep() {
    if (this.ctx) this.#play('pass', 0.4, { rate: 1.2, from: PASS_PEAK - 0.55, pan: -0.8, panTo: 0.8, panTime: 0.9 });
  }

  playBeep(finalGo = false) {
    if (!this.ctx || this.muted) return;
    this.#tone(finalGo ? 1320 : 660, 0.16, finalGo ? 0.75 : 0.22);
    if (finalGo) this.#play('cheer', 0.3);
  }

  // Steady electronic tone like the ones used at real starts
  #tone(hz, volume, length) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.setValueAtTime(volume, t + length - 0.05);
    gain.gain.linearRampToValueAtTime(0, t + length);
    osc.connect(gain).connect(this.output);
    osc.start(t);
    osc.stop(t + length);
  }

  // Wheelspin when the lights go out
  playLaunch() {
    if (this.ctx) this.#play('launch', 0.5);
  }

  playBoostKick() {
    if (!this.ctx || !this.active) return;
    this.#play('nitro', 0.4, { rate: 1.15 });
    this.#backfire(2, 0.4);
  }

  playImpact(strength = 0.6, isHeavy = false) {
    if (!this.ctx || !this.active) return;
    const t = this.ctx.currentTime;
    // Contact in quick succession means sliding along something
    const sliding = t - this.lastBumpAt < 0.4;
    this.lastBumpAt = t;
    if (!isHeavy && t - this.lastImpactAt < (sliding ? 0.55 : 0.12)) return;
    this.lastImpactAt = t;
    const s = clamp(strength, 0.12, 1);
    const rate = 0.9 + Math.random() * 0.2;
    if (isHeavy) this.#play('crashHeavy', 0.55 + 0.45 * s, { rate });
    else if (s > 0.42) this.#play('crash', 0.45 + 0.55 * s, { rate });
    else if (sliding) this.#play('scrape', 0.2 + 0.6 * s, { rate });
    else this.#play('bump', 0.2 + 0.9 * s, { rate });
  }

  // A trackside bell: one stroke per lap, three for the last one
  playLapChime(finalLap = false) {
    if (!this.ctx || this.muted) return;
    const strokes = finalLap ? 3 : 1;
    // Partials of a struck bell: [pitch, loudness, ring time]
    const partials = [[0.5, 0.35, 1.6], [1, 1, 1.3], [1.19, 0.6, 1], [1.5, 0.35, 0.8], [2, 0.55, 0.7], [2.74, 0.25, 0.45], [3.76, 0.15, 0.25]];
    for (let i = 0; i < strokes; i++) {
      const t = this.ctx.currentTime + i * 0.28;
      for (const [ratio, level, ring] of partials) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.frequency.value = 784 * ratio;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.055 * level, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + ring);
        osc.connect(gain).connect(this.output);
        osc.start(t);
        osc.stop(t + ring);
      }
    }
  }

  // The grandstands react to the finish
  playFinish(won = false) {
    if (!this.ctx) return;
    this.#play('cheer', won ? 0.95 : 0.5);
    if (won) this.#play('cheer', 0.6, { rate: 0.94, delay: 2.6 });
  }

  // The engines go quiet behind the results, the crowd takes a little longer
  endRace(won = false) {
    if (!this.ctx) return;
    this.silence(0.5, true);
    const crowd = this.loops.crowd?.gain;
    if (!crowd) return;
    const t = this.ctx.currentTime;
    crowd.setTargetAtTime(won ? 0.55 : 0.35, t, 0.4);
    crowd.setTargetAtTime(0.1, t + 7, 2.5);
    crowd.goal = 0.1;
  }
}
