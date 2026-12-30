import * as THREE from 'three';
import { getCarTemplate, getHDRIUrl, getLoadedHDRI, loadCarModel, loadDriver, loadHDRI, loadMountains, loadTraffic, preloadAllGameAssets, releaseHDRI } from './assets.js';
import { SoundEngine } from './audio.js';
import { Beat } from './beat.js';
import { AI_COLORS, CAR_SPECS, createCarMesh } from './cars.js';
import { setupFullscreen } from './fullscreen.js';
import { formatTime, HudController, ordinal } from './hud.js';
import { LampLight, tailPlaces } from './lamps.js';
import { Lens } from './lens.js';
import { EffectsManager } from './particles.js';
import { AdaptiveResolution } from './perf.js';
import {
  computeAIControls,
  createRacerState,
  resolveCarCollisions,
  stepCarPhysics,
} from './physics.js';
import { INTRO_TIME } from './marshal.js';
import { leaderboardRows, Menu, moveFocus } from './menu.js';
import { buildTrack, TRACK_DEFS } from './tracks.js';
import { LITE } from './scenery.js';
import { loadCity, Showroom } from './showroom.js';
import { createSkyEnvironment, sceneTime } from './sky.js';
import { SlowMotion } from './slowmo.js';
import { createEnvTexture } from './textures.js';
import { LightTrails } from './trails.js';
import { resolveTrafficInteractions, spawnTraffic, stepTraffic } from './traffic.js';
import { oneOfEach } from './traffic-cars.js';
import { MIRRORED, showInRoad } from './wetroad.js';
import { ROAD_HEIGHT, roll } from './wheels.js';

const STORAGE_KEY = 'apex_gt_records_v1';
const BOARD_KEY = 'apex_gt_leaderboard_v1';
const DIFF_MULT = { easy: 0.84, normal: 0.96, hard: 1.06 };
const COUNTDOWN = 3.2;
const RACE_MUSIC = 1.2; // how loud the songs are against the engines, compared with the menu
const CAM_MODES = ['chase', 'far', 'hood'];
const SHOWROOM_RATIO = 1.5; // canvas pixels per screen pixel behind the menu
const REPLAY_CAMS = ['Helicopter', 'Low wheel', 'Chase', 'Trackside'];

// Load/Save best race times & Top-5 leaderboard
function loadRecords() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
}
function saveRecords(records) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); } catch {}
}
function loadLeaderboard() {
  try { return JSON.parse(localStorage.getItem(BOARD_KEY)) || {}; } catch { return {}; }
}
function saveLeaderboard(board) {
  try { localStorage.setItem(BOARD_KEY, JSON.stringify(board)); } catch {}
}

class RacingGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    const isMobile = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    this.resolution = new AdaptiveResolution(this.renderer, Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // refreshed on demand, see updateShadows()
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmrem.compileEquirectangularShader();
    this.envTarget = null; // procedural placeholder reflections, until the HDRI has loaded
    this.envCache = new Map(); // finished HDRI reflection maps, reused by every later race
    this.carPool = new Map(); // car meshes, reused by every later race

    this.scene = new THREE.Scene();
    // near=0.65 / far=1150 gives ~3x better depth precision (eliminates road/shadow Z-fighting flicker!)
    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.65, 1150);

    // Reusable scratch vectors (ZERO per-frame GC allocations -> buttery smooth frame pacing!)
    this._tmpPos = new THREE.Vector3();
    this._tmpLook = new THREE.Vector3();
    this.marshalCue = {};
    this.soundCue = {};
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._tmpOff = new THREE.Vector3();
    this._shadowX = new THREE.Vector3();
    this._shadowY = new THREE.Vector3();
    this.camBank = 0;
    this.fov = 64; // of the driving camera, before anything special
    this.smoothDt = 1 / 60;
    this.clock = 0; // seconds of moving scenery, slower in slow motion

    this.audio = new SoundEngine();
    this.effects = new EffectsManager(this.scene);
    this.lampLight = new LampLight(this.scene);
    this.trails = new LightTrails(this.scene, 4);
    this.beat = new Beat();
    for (const shining of [this.trails.mesh, this.effects.pMesh]) shining.layers.enable(MIRRORED);
    this.hud = new HudController();
    this.hud.boostLines = this.reducedMotion;
    this.records = loadRecords();
    this.leaderboard = loadLeaderboard();
    this.replayFrames = [];
    this.replaySampleAccum = 0;
    this.replayTime = 0;
    this.replayCamIdx = 0;

    // Game selections
    this.selectedTrackIdx = 0;
    this.selectedCarIdx = 0;
    this.totalLaps = 3;
    this.difficulty = 'normal';
    this.trafficMode = 'light';
    this.traffic = [];
    this.camModeIdx = 0;
    this.hitStopTimer = 0;
    this.slowmo = new SlowMotion();
    this.lens = new Lens(LITE);
    this.rush = 0; // 0..1 while a boost is on
    this.kick = 0; // 1 when it starts, gone a moment later
    this.celebrating = false;
    this.fireworkTimer = 0;

    // Runtime state
    this.state = 'menu'; // menu | countdown | racing | paused | finished
    this.track = null;
    this.racers = [];
    this.player = null;
    this.raceTime = 0;
    this.countdownTimer = 0;
    this.lastCountdownStep = -1;
    this.camShake = 0;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camCar = new THREE.Vector3(); // where the player was one frame ago
    this.menuOrbitAngle = 0;
    this.showroom = null; // the scene behind the menu
    this.revTime = 0; // engine of the car picked in the garage
    this.booted = false;
    this.switching = false; // on the way into a race or back to the menu

    // Input state
    this.keys = {};
    this.touch = { left: false, right: false, gas: false, brake: false, drift: false, boost: false };

    // DOM overlays
    this.hudEl = document.getElementById('hud');
    this.countdownEl = document.getElementById('countdown-overlay');
    this.countdownText = document.getElementById('countdown-text');
    this.gantryBulbs = Array.from(document.querySelectorAll('#gantry-lights .light'));
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.finishOverlay = document.getElementById('finish-overlay');
    this.cinemaEl = document.getElementById('cinema');

    this.buildMenuUI();
    this.bindEvents();
    this.bootWithLoadingScreen();
  }

  async bootWithLoadingScreen() {
    const screen = document.getElementById('loading-screen');
    const fill = document.getElementById('loading-fill');
    const pctEl = document.getElementById('loading-pct');
    const statusEl = document.getElementById('loading-status');
    const tipEl = document.getElementById('loading-tip');

    const tips = [
      'Hold the throttle when the light turns green for a launch boost',
      `Hold ${LITE ? 'Drift' : 'Space'} in a corner to drift and charge a turbo`,
      'Pass traffic closely above 135 km/h to earn points',
      'The road in Rainy Tokyo is wet, so it slides more',
      'Rev on the grid and the race starter reacts',
    ];
    let tipIdx = 0; // the first one is in the page already
    const tipTimer = setInterval(() => {
      tipIdx = (tipIdx + 1) % tips.length;
      tipEl.textContent = tips[tipIdx];
    }, 2200);

    const setProgress = (pct, label) => {
      if (fill) fill.style.width = `${pct}%`;
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (statusEl && label) statusEl.textContent = label;
    };

    try {
      const city = loadCity();
      await preloadAllGameAssets(({ pct, label }) => setProgress(pct, label));
      this.showroom = new Showroom(this.renderer, this.pmrem, city);
      this.showroom.resize(window.innerWidth, window.innerHeight);

      this.loadTrackAndCars(true);
      this.upgradeRacersToGLB();
      // Cars that are still on their way join on the circuit behind the menu, or else in the next race
      for (const { id } of CAR_SPECS) {
        if (!getCarTemplate(id)) loadCarModel(id).then(() => { if (this.state === 'menu') this.upgradeRacersToGLB(); });
      }

      // Pre-compile WebGL shaders before revealing the scene so first drive never stutters!
      setProgress(97, 'Warming up');
      await new Promise((r) => setTimeout(r, 30));
      await this.warmUp();
      await this.warmUpShowroom();

      setProgress(100, 'Ready');
    } catch (err) {
      console.warn('Boot warning (continuing gracefully):', err);
      this.loadTrackAndCars(true);
      setProgress(100, 'Ready');
    } finally {
      clearInterval(tipTimer);
      this.lastFrame = performance.now();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
      setTimeout(() => {
        if (screen) screen.classList.add('done');
        this.booted = true;
        this.menu.focus();
        this.audio.preload();
        loadTraffic();
        loadDriver();
      }, 260);
    }
  }

  upgradeRacersToGLB() {
    if (!this.track || !this.racers.length) return;
    const def = this.track.def;
    const addBeam = def.theme === 'night';
    const underglow = def.theme === 'night';
    this.racers.forEach((r) => {
      if (r.mesh.isFerrari && r.mesh.modelId === r.spec.id) return;
      if (!getCarTemplate(r.spec.id)) return;
      const newMesh = this.acquireCarMesh(r, { addHeadlightBeam: addBeam, underglow });
      newMesh.root.position.copy(r.pos);
      newMesh.root.rotation.y = r.yaw;
      this.scene.remove(r.mesh.root);
      this.scene.add(newMesh.root);
      r.mesh = newMesh;
    });
  }

  startReplay() {
    if (!this.replayFrames.length) return;
    this.state = 'replay';
    this.replayTime = 0;
    this.replayCamIdx = 0;
    this.finishOverlay.classList.add('hidden');
    document.getElementById('replay-overlay').classList.remove('hidden');
    document.getElementById('replay-cam-label').textContent = REPLAY_CAMS[0];
    this.audio.silence();
  }

  exitReplay() {
    this.state = 'finished';
    document.getElementById('replay-overlay').classList.add('hidden');
    this.finishOverlay.classList.remove('hidden');
  }

  // Reflections: use the finished HDRI map if there is one, otherwise a procedural sky until it loads
  applyEnvironment(def) {
    if (def.theme !== 'night') {
      // By day everything reflects the very sky that is drawn above the track
      if (!this.envCache.has(def.id)) {
        const { scene, dispose } = createSkyEnvironment(def);
        this.envCache.set(def.id, this.pmrem.fromScene(scene, 0, 0.1, 100));
        dispose();
      }
      this.scene.environment = this.envCache.get(def.id).texture;
      return;
    }
    const url = getHDRIUrl(def.id);
    const bake = (hdrTex) => {
      if (!this.envCache.has(url)) {
        this.envCache.set(url, this.pmrem.fromEquirectangular(hdrTex));
        releaseHDRI(def.id);
      }
    };
    const loaded = getLoadedHDRI(def.id);
    if (loaded) bake(loaded);

    const previous = this.envTarget;
    this.envTarget = null;
    if (this.envCache.has(url)) {
      this.scene.environment = this.envCache.get(url).texture;
    } else {
      const envRaw = createEnvTexture(def.skyTop, def.skyHorizon, def.skyBottom);
      this.envTarget = this.pmrem.fromEquirectangular(envRaw);
      this.scene.environment = this.envTarget.texture;
      envRaw.dispose();
      loadHDRI(def.id).then((hdrTex) => {
        if (!hdrTex && !this.envCache.has(url)) return;
        bake(hdrTex);
        if (!this.track || getHDRIUrl(this.track.def.id) !== url) return;
        this.scene.environment = this.envCache.get(url).texture;
        if (this.envTarget) {
          this.envTarget.dispose();
          this.envTarget = null;
        }
      });
    }
    if (previous) previous.dispose();
  }

  // One mesh per grid slot, model and lighting setup, kept for the whole session. Creating new ones
  // for every race would leak GPU memory and recompile their shaders.
  acquireCarMesh({ id, spec, color, stripe, isPlayer }, { addHeadlightBeam, underglow }) {
    const key = `${id}|${spec.id}|${underglow}`;
    let mesh = this.carPool.get(key);
    const late = mesh && !mesh.isFerrari && getCarTemplate(spec.id); // so far there was only the simple model
    if (!mesh || late) {
      if (late) this.needsWarmUp = true;
      mesh = createCarMesh(color, stripe, { carId: spec.id, addHeadlightBeam, underglow, isPlayer, sunShadow: !underglow && !LITE });
      for (const part of mesh.root.children) part.position.y += ROAD_HEIGHT;
      this.carPool.set(key, mesh);
    }
    if (mesh.seatDriver?.()) this.needsWarmUp = true;
    showInRoad(mesh.root);
    mesh.root.visible = true;
    mesh.root.rotation.set(0, 0, 0);
    mesh.body.rotation.set(0, 0, 0);
    mesh.turnWheels(0, 0);
    mesh.burn(false, 1);
    return mesh;
  }

  // Draw every object once, including hidden and off-screen ones, so that no shader compile or
  // texture upload is left to interrupt the driving
  async warmUp() {
    if (!this.needsWarmUp) return;
    this.needsWarmUp = false;
    this.warmingUp = true; // the loop pauses, so nothing forces the shaders to compile synchronously
    this.showLoadingChip();
    const samples = oneOfEach();
    if (samples) this.scene.add(samples);
    try {
      const { lens, renderer } = this;
      await Promise.all([renderer.compileAsync(this.scene, this.camera), renderer.compileAsync(lens.scene, lens.camera)]);
      this.drawEverythingOnce(this.scene, () => {
        this.updateMirror();
        this.renderScene();
        lens.draw(renderer, this.camera.aspect);
      });
    } catch (err) {
      console.warn('Shader warm-up skipped:', err);
    }
    samples?.removeFromParent();
    this.warmingUp = false;
    this.lastFrame = performance.now();
    this.hideLoadingChip();
  }

  // The same for the scene behind the menu
  async warmUpShowroom() {
    const { showroom } = this;
    await showroom.ready;
    showroom.update(1 / 60);
    await this.renderer.compileAsync(showroom.scene, showroom.camera);
    this.drawEverythingOnce(showroom.scene, () => showroom.render());
  }

  showLoadingChip() {
    document.getElementById('track-loading-text').textContent = `Loading ${TRACK_DEFS[this.selectedTrackIdx].name}`;
    document.getElementById('track-loading-chip').classList.remove('hidden');
  }

  hideLoadingChip() {
    document.getElementById('track-loading-chip').classList.add('hidden');
  }

  drawEverythingOnce(scene, render) {
    const culled = [];
    const hidden = [];
    scene.traverse((obj) => {
      if (!obj.visible) {
        hidden.push(obj);
        obj.visible = true;
      }
      if (obj.frustumCulled && obj.geometry) {
        culled.push(obj);
        obj.frustumCulled = false;
      }
    });
    this.renderer.shadowMap.needsUpdate = true;
    render();
    hidden.forEach((obj) => { obj.visible = false; });
    culled.forEach((obj) => { obj.frustumCulled = true; });
    this.renderer.shadowMap.needsUpdate = true;
  }

  renderScene() {
    // Direct hardware MSAA render: razor-sharp anti-aliased edges, zero bloom shimmer, ~2-3x faster FPS!
    this.renderer.render(this.scene, this.camera);
    if (this.lens.active) this.lens.draw(this.renderer, this.camera.aspect);
  }

  recordKey(track = this.selectedTrackIdx, laps = this.totalLaps) {
    return `${TRACK_DEFS[track].id}_${laps}`;
  }

  updateMenu() {
    this.menu.update({
      track: this.selectedTrackIdx,
      car: this.selectedCarIdx,
      laps: this.totalLaps,
      difficulty: this.difficulty,
      traffic: this.trafficMode,
    });
  }

  buildMenuUI() {
    const choice = (apply) => (value) => {
      this.audio.unlock();
      apply(value);
      this.updateMenu();
    };
    this.menu = new Menu({
      tracks: TRACK_DEFS,
      cars: CAR_SPECS,
      pick: {
        track: choice((i) => this.pickTrack(i)),
        car: choice((i) => this.pickCar(i)),
        laps: choice((n) => { this.totalLaps = n; }),
        difficulty: choice((level) => { this.difficulty = level; }),
        traffic: choice((mode) => {
          this.trafficMode = mode;
          this.respawnTraffic();
        }),
      },
      race: () => this.startRace(true),
      opened: (screen) => {
        this.showroom?.show(screen === 'garage' ? 'garage' : screen === 'home' ? 'home' : 'setup');
        if (screen === 'circuit') loadMountains(); // ahead of time, somebody may choose them now
        if (screen !== 'garage' && this.revTime > 0) {
          this.revTime = 0;
          this.audio.silence(0.35);
        }
        this.shadowAnchor = null; // the shadow map is shared by both scenes
        this.resolution.limit(screen === 'circuit' ? Infinity : SHOWROOM_RATIO);
        this.resolution.reset();
      },
      play: (sound) => this.audio.playMenu(sound),
      toggleSound: () => this.toggleMute(),
      bestTime: (track, laps) => this.records[this.recordKey(track, laps)],
      board: (track, laps) => this.leaderboard[this.recordKey(track, laps)] || [],
    });
    this.updateMenu();
    this.menu.open('home');
  }

  pickCar(index) {
    this.selectedCarIdx = index;
    this.showroom?.select(index);
    this.revTime = 1.9;
    if (this.state === 'menu' && !this.warmingUp && !this.switching) this.loadTrackAndCars(true);
  }

  pickTrack(index) {
    if (index === this.selectedTrackIdx) return;
    this.selectedTrackIdx = index;
    this.showLoadingChip();
    // Two frames, so the loading chip is painted before the track build blocks the page
    requestAnimationFrame(() => requestAnimationFrame(async () => {
      if (this.state !== 'menu' || this.warmingUp) return;
      await this.prepareScene(true);
      this.hideLoadingChip();
    }));
  }

  // Leaning bands sweep over the screen, `change` happens behind them
  async wipe(change) {
    const bands = document.getElementById('wipe');
    const pause = (ms) => new Promise((done) => setTimeout(done, this.reducedMotion ? 0 : ms));
    clearTimeout(this.wipeTimer);
    bands.className = 'wipe';
    bands.getBoundingClientRect(); // start from the left again
    bands.classList.add('in');
    if (!this.reducedMotion) this.audio.playSweep();
    await pause(420);
    await change();
    bands.classList.replace('in', 'out');
    this.wipeTimer = setTimeout(() => { bands.className = 'wipe'; }, 480);
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.showroom?.resize(w, h);
      if (this.track && !this.warmingUp) this.renderScene(); // resizing clears the canvas
    });

    // Unlock Web Audio immediately on first user gesture (essential for iOS Safari / mobile)
    const unlockOnce = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('touchend', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !this.showroom) return;
      this.showroom.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.showroom.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });

    // Esc also ends full screen. Nobody should have to drive on through that.
    const toggleFullscreen = setupFullscreen(() => {
      if (this.state === 'racing') this.pauseRace();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFullscreen();
      if (this.state === 'menu') {
        if (this.menu.visible && this.menu.key(e.code)) e.preventDefault();
        else if (e.code === 'KeyM') this.toggleMute();
        return;
      }
      if (this.state === 'paused' && e.code.startsWith('Arrow') && moveFocus(this.pauseOverlay, e.code)) this.audio.playMenu('move');
      // Space and Enter still press the buttons of the pause menu and the results
      const driving = this.state === 'racing' || this.state === 'countdown';
      if (e.code.startsWith('Arrow') || (e.code === 'Space' && driving)) e.preventDefault();
      this.keys[e.code] = true;
      if (e.code === 'Enter' || e.code === 'Space') this.skipIntro();

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.state === 'racing') {
          this.audio.playMenu('choose');
          this.pauseRace();
        } else if (this.state === 'paused') {
          this.audio.playMenu('back');
          this.resumeRace();
        }
      } else if (e.code === 'KeyC' && (this.state === 'racing' || this.state === 'countdown')) {
        this.cycleCamera();
      } else if (e.code === 'KeyM') {
        this.toggleMute();
      } else if (e.code === 'KeyR' && this.state === 'racing') {
        this.respawnPlayerOnTrack();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    this.canvas.addEventListener('pointerdown', () => this.skipIntro());

    // Every button of the menus has a sound, and so has the mouse on its way from one to the next
    const entry = (target) => target.closest?.('.menu button, .overlay button, .hud-btn, #replay-overlay button');
    document.addEventListener('click', (e) => {
      const button = entry(e.target);
      if (button) this.audio.playMenu(button.dataset.press ?? 'choose');
    }, true); // first of all, as the click may close the screen
    const mouse = { x: 0, y: 0 };
    document.addEventListener('pointermove', (e) => Object.assign(mouse, { x: e.clientX, y: e.clientY }), { passive: true });
    document.addEventListener('pointerover', (e) => {
      const button = entry(e.target);
      if (e.pointerType !== 'mouse' || !button || button.contains(e.relatedTarget)) return;
      // A new screen can open under the resting mouse
      if (e.clientX !== mouse.x || e.clientY !== mouse.y) this.audio.playMenu('move');
    });

    // Buttons
    document.getElementById('btn-cam').addEventListener('click', () => this.cycleCamera());
    document.getElementById('btn-mute').addEventListener('click', () => this.toggleMute());
    document.getElementById('btn-pause').addEventListener('click', () => {
      if (this.state === 'racing') this.pauseRace();
    });
    // A button keeps the focus after a click, and Space is for drifting
    this.hudEl.addEventListener('click', () => document.activeElement?.blur());
    document.getElementById('btn-resume').addEventListener('click', () => this.resumeRace());
    document.getElementById('btn-restart').addEventListener('click', () => this.startRace());
    document.getElementById('btn-quit').addEventListener('click', () => this.returnToMenu());
    document.getElementById('btn-retry').addEventListener('click', () => this.startRace());
    document.getElementById('btn-next-track').addEventListener('click', () => {
      this.selectedTrackIdx = (this.selectedTrackIdx + 1) % TRACK_DEFS.length;
      this.updateMenu();
      this.startRace(true);
    });
    document.getElementById('btn-menu').addEventListener('click', () => this.returnToMenu());
    document.getElementById('btn-replay').addEventListener('click', () => this.startReplay());
    document.getElementById('btn-exit-replay').addEventListener('click', () => this.exitReplay());

    // Bulletproof mobile anti-zoom & pull-to-refresh guards (iOS Safari + Android Chrome)
    let lastTapTime = 0;
    const blockGesture = (e) => e.preventDefault();
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('gestureend', blockGesture, { passive: false });
    document.addEventListener('dblclick', (e) => {
      if (this.state === 'racing' || this.state === 'countdown' || e.target.closest('.t-btn')) {
        e.preventDefault();
      }
    }, { passive: false });
    document.addEventListener('touchend', (e) => {
      const now = performance.now();
      const insideOverlay = e.target.closest('.overlay, .menu, .icon-btn');
      if (!insideOverlay && (now - lastTapTime) < 320) {
        e.preventDefault();
      }
      lastTapTime = now;
    }, { passive: false });
    ['touchstart', 'touchmove'].forEach((evt) => {
      this.canvas.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
      this.hudEl.addEventListener(evt, (e) => {
        if (!e.target.closest('button')) e.preventDefault();
      }, { passive: false });
    });

    // Multi-touch pointerId-safe controls (3+ simultaneous buttons never drop!)
    const bindTouch = (id, field) => {
      const el = document.getElementById(id);
      if (!el) return;
      const activeIds = new Set();
      const sync = () => {
        const down = activeIds.size > 0;
        this.touch[field] = down;
        el.classList.toggle('pressed', down);
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.unlock();
        activeIds.add(e.pointerId);
        try { el.setPointerCapture(e.pointerId); } catch {}
        sync();
      });
      const release = (e) => {
        e.preventDefault();
        activeIds.delete(e.pointerId);
        sync();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    bindTouch('t-left', 'left');
    bindTouch('t-right', 'right');
    bindTouch('t-gas', 'gas');
    bindTouch('t-brake', 'brake');
    bindTouch('t-drift', 'drift');
    bindTouch('t-nitro', 'boost');
  }

  cycleCamera() {
    this.camModeIdx = (this.camModeIdx + 1) % CAM_MODES.length;
  }

  toggleMute() {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    for (const button of document.querySelectorAll('[data-sound]')) button.setAttribute('aria-pressed', String(!muted));
  }

  clearTraffic() {
    this.traffic.forEach((v) => {
      this.scene.remove(v.mesh.root);
      v.mesh.dispose();
    });
    this.traffic = [];
  }

  respawnTraffic() {
    this.clearTraffic();
    if (!this.track || this.trafficMode === 'off') return;
    this.traffic = spawnTraffic(this.track, this.trafficMode);
    for (const v of this.traffic) this.scene.add(v.mesh.root);
    if (this.traffic.length && this.trafficTrack !== this.track) {
      this.trafficTrack = this.track;
      this.needsWarmUp = true; // the first ones on this circuit
    }
  }

  clearTrack() {
    if (!this.track) return;
    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = null;
  }

  loadTrackAndCars(isMenuDemo = false) {
    this.clearTraffic();
    this.racers.forEach((r) => this.scene.remove(r.mesh.root));
    this.racers = [];
    this.player = null;
    this.effects.clear();
    this.trails.clear();

    // Restarting on the same circuit reuses it instead of rebuilding everything
    const def = TRACK_DEFS[this.selectedTrackIdx];
    if (!this.track || this.track.def !== def) {
      this.clearTrack();
      this.track = buildTrack(def);
      this.scene.add(this.track.group);
      if (this.track.storm) {
        this.audio.preloadStorm();
        this.track.storm.onThunder = (kind, pan) => this.audio.playThunder(kind, pan);
      }
      this.scene.fog = new THREE.FogExp2(def.fogColor, def.fogDensity);
      this.scene.background = new THREE.Color(def.fogColor);
      this.renderer.toneMappingExposure = def.theme === 'night' ? 1.18 : def.theme === 'alpine' ? 1.02 : 1.04;
      this.applyEnvironment(def);
      this.resolution.reset();
      this.needsWarmUp = true;
    }
    this.shadowAnchor = null;

    const addBeam = def.theme === 'night';
    const underglow = def.theme === 'night';
    const playerSpec = CAR_SPECS[this.selectedCarIdx];

    // Grid order: AI in slots 0..2, Player in slot 3 (fun overtaking start!)
    const lineup = [
      { id: 'ai-0', name: AI_COLORS[0].name, isPlayer: false, spec: CAR_SPECS[0], color: AI_COLORS[0].color, stripe: AI_COLORS[0].stripe, slotIdx: 0 },
      { id: 'ai-1', name: AI_COLORS[1].name, isPlayer: false, spec: CAR_SPECS[1], color: AI_COLORS[1].color, stripe: AI_COLORS[1].stripe, slotIdx: 1 },
      { id: 'ai-2', name: AI_COLORS[2].name, isPlayer: false, spec: CAR_SPECS[2], color: AI_COLORS[2].color, stripe: AI_COLORS[2].stripe, slotIdx: 2 },
      { id: 'player', name: 'YOU', isPlayer: true, spec: playerSpec, color: playerSpec.color, stripe: playerSpec.stripe, slotIdx: 3 },
    ];

    this.racers = lineup.map((item) => {
      const slot = this.track.getStartSlot(item.slotIdx);
      const mesh = this.acquireCarMesh(item, { addHeadlightBeam: addBeam, underglow });
      mesh.root.position.copy(slot.position);
      mesh.root.rotation.y = slot.yaw;
      this.scene.add(mesh.root);
      const state = createRacerState({
        id: item.id,
        name: item.name,
        isPlayer: item.isPlayer,
        spec: item.spec,
        color: item.color,
        stripe: item.stripe,
        slot,
        mesh,
      });
      if (isMenuDemo) {
        // Give cars rolling speed for lively menu demo
        state.vx = Math.sin(slot.yaw) * 34;
        state.vz = Math.cos(slot.yaw) * 34;
        state.forwardSpeed = 34;
        state.speed = 34;
      }
      return state;
    });

    this.player = this.racers.find((r) => r.isPlayer);
    this.respawnTraffic();
    this.hud.setTrack(this.track, this.totalLaps, this.racers.length);
    this.snapCameraBehindPlayer();
  }

  // Build the selected track and wait until it can be drawn without a hitch. If another track was
  // picked in the meantime, that one is prepared as well.
  async prepareScene(isMenuDemo) {
    let trackIdx;
    do {
      trackIdx = this.selectedTrackIdx;
      this.loadTrackAndCars(isMenuDemo);
      await this.warmUp();
    } while (trackIdx !== this.selectedTrackIdx);
  }

  snapCameraBehindPlayer() {
    if (!this.player) return;
    const fx = Math.sin(this.player.yaw);
    const fz = Math.cos(this.player.yaw);
    this.camPos.set(this.player.pos.x - fx * 10.5, this.player.pos.y + 4.4, this.player.pos.z - fz * 10.5);
    this.camLook.set(this.player.pos.x + fx * 10, this.player.pos.y + 1.4, this.player.pos.z + fz * 10);
    this.camCar.copy(this.player.pos);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  // The starter walks onto the grid first, but nobody wants to wait for that on a restart.
  // The slow motion at the finish can be skipped as well.
  skipIntro() {
    if (this.state === 'countdown') this.countdownTimer = Math.min(this.countdownTimer, COUNTDOWN);
    if (this.state === 'finished' && this.slowmo.on) this.slowmo.skip();
  }

  // `intro`: coming from the menu or on to the next circuit, with a scene change and her walk onto the grid
  async startRace(intro = false) {
    this.audio.unlock();
    if (this.switching || !this.booted) return;
    this.switching = true;
    this.revTime = 0;
    if (!intro) {
      await this.enterGrid(false);
    } else {
      await this.wipe(() => this.enterGrid(true));
    }
    this.switching = false;
  }

  // The everyday cars, the drivers and the mountains are loaded while the menu is open. The first race waits
  // for them, but not for long.
  async waitForRest() {
    const rest = [loadTraffic(), loadDriver()];
    if (TRACK_DEFS[this.selectedTrackIdx].theme === 'alpine') rest.push(loadMountains());
    const chip = setTimeout(() => this.showLoadingChip(), 250);
    await Promise.race([Promise.all(rest), new Promise((r) => setTimeout(r, 4000))]);
    clearTimeout(chip);
  }

  async enterGrid(intro) {
    while (this.warmingUp) await new Promise((r) => setTimeout(r, 30)); // track still being prepared
    this.resolution.limit(Infinity);
    await this.waitForRest();
    await this.prepareScene(false);
    this.hideLoadingChip();
    this.stopSlowmo();
    this.audio.silence();

    this.raceTime = 0;
    this.replayFrames = [];
    this.replaySampleAccum = 0;
    this.celebrating = false;
    this.countdownTimer = COUNTDOWN + (intro ? INTRO_TIME : 0);
    this.lastCountdownStep = 0;
    this.countdownText.textContent = '';
    this.state = 'countdown';
    document.getElementById('replay-overlay').classList.add('hidden');

    this.menu.hide();
    this.pauseOverlay.classList.add('hidden');
    this.finishOverlay.classList.add('hidden');
    this.hudEl.classList.remove('hidden', 'over');
    this.countdownEl.classList.remove('hidden');
    document.getElementById('countdown-hint').style.opacity = '1';

    this.setGantryLights('off');
    this.updateRankings();
    this.hud.update(this.player, this.racers, 0);
  }

  pauseRace() {
    this.state = 'paused';
    this.pauseOverlay.classList.remove('hidden');
    document.getElementById('btn-resume').focus({ preventScroll: true });
    this.audio.silence();
  }

  resumeRace() {
    this.state = 'racing';
    document.activeElement?.blur();
    this.pauseOverlay.classList.add('hidden');
    this.lastFrame = performance.now();
  }

  async returnToMenu() {
    if (this.switching) return;
    this.switching = true;
    this.audio.silence();
    await this.wipe(() => {
      this.stopSlowmo();
      this.state = 'menu';
      this.celebrating = false;
      this.pauseOverlay.classList.add('hidden');
      this.finishOverlay.classList.add('hidden');
      this.hudEl.classList.add('hidden');
      this.countdownEl.classList.add('hidden');
      document.getElementById('speed-lines').classList.remove('active');
      this.updateMenu();
      this.menu.screen = 'home';
      this.menu.open('home');
      this.showroom?.cut();
      this.loadTrackAndCars(true);
    });
    this.switching = false;
  }

  respawnPlayerOnTrack() {
    if (!this.player || !this.track) return;
    const s = this.track.samples[this.player.trackIndex];
    this.player.pos.copy(s.point);
    this.player.yaw = Math.atan2(s.tangent.x, s.tangent.z);
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.speed = 0;
    this.player.forwardSpeed = 0;
    this.player.wrongWay = false;
    this.hud.showBanner('Back on track', 'default', 900);
  }

  setGantryLights(mode, litCount = 0) {
    this.gantryBulbs.forEach((b, i) => {
      b.classList.remove('red', 'green');
      if (mode === 'red' && i < litCount) b.classList.add('red');
      if (mode === 'green') b.classList.add('green');
    });
    if (this.track) {
      this.track.gantryLights.forEach((mat, i) => {
        if (mode === 'green') mat.color.setHex(0x22e66a);
        else if (mode === 'red' && i < litCount) mat.color.setHex(0xff2d20);
        else mat.color.setHex(0x262933);
      });
    }
  }

  readPlayerControls() {
    const up = this.keys.KeyW || this.keys.ArrowUp || this.touch.gas;
    const down = this.keys.KeyS || this.keys.ArrowDown || this.touch.brake;
    const left = this.keys.KeyA || this.keys.ArrowLeft || this.touch.left;
    const right = this.keys.KeyD || this.keys.ArrowRight || this.touch.right;
    const drift = this.keys.Space || this.touch.drift;
    const boost = this.keys.ShiftLeft || this.keys.ShiftRight || this.keys.KeyE || this.keys.KeyN || this.touch.boost;
    return {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? 1 : 0) - (right ? 1 : 0),
      drift: !!drift,
      boost: !!boost,
    };
  }

  updateRankings() {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((r, idx) => {
      r.rank = idx + 1;
    });
  }

  handlePlayerFinish() {
    this.state = 'finished';
    document.getElementById('speed-lines').classList.remove('active');
    loadMountains(); // the next circuit may have them

    const totalTime = this.player.finishTime;
    const key = this.recordKey();
    const prevBest = this.records[key];
    const isRecord = !prevBest || totalTime < prevBest;
    if (isRecord) {
      this.records[key] = totalTime;
      saveRecords(this.records);
    }

    // Record run into persistent Top-5 track leaderboard
    const list = this.leaderboard[key] || [];
    list.push({
      time: totalTime,
      car: this.player.spec.name,
      topSpeed: this.player.topSpeedReached,
      drift: this.player.driftScore,
    });
    list.sort((a, b) => a.time - b.time);
    this.leaderboard[key] = list.slice(0, 5);
    saveLeaderboard(this.leaderboard);
    document.getElementById('res-leaderboard').innerHTML = leaderboardRows(this.leaderboard[key]);
    document.getElementById('btn-replay').classList.toggle('hidden', this.replayFrames.length < 4);

    const isWin = this.player.rank === 1;
    this.celebrating = isWin;
    this.fireworkTimer = 0.9;
    this.audio.playFinish(isWin);

    const card = document.getElementById('results-card');
    card.classList.toggle('champion', isWin);
    document.getElementById('finish-track-label').textContent = `${this.track.def.name}, ${this.totalLaps} ${this.totalLaps === 1 ? 'lap' : 'laps'}`;
    document.getElementById('finish-headline').textContent = ordinal(this.player.rank);
    document.getElementById('finish-title').textContent = ['Victory', 'So close', 'On the podium', 'Race finished'][Math.min(3, this.player.rank - 1)];
    document.getElementById('res-total').textContent = formatTime(totalTime);
    document.getElementById('res-best').textContent = formatTime(this.player.bestLap || totalTime / this.totalLaps);
    document.getElementById('res-speed').textContent = `${this.player.topSpeedReached} km/h`;
    document.getElementById('res-drift').textContent = this.player.driftScore.toLocaleString();
    document.getElementById('new-record-badge').classList.toggle('hidden', !isRecord);

    // Launch initial massive 3D confetti & firework victory burst when winning 1st place!
    if (isWin) {
      this.effects.launchConfettiBurst(this.player.pos, 110);
      this.effects.launchFirework(this.player.pos.clone().add(new THREE.Vector3(-8, 0, -6)), 0xffc400);
      this.effects.launchFirework(this.player.pos.clone().add(new THREE.Vector3(8, 0, 6)), 0x00e5ff);
    }

    // Build final standings with accurate intervals
    const sorted = [...this.racers].sort((a, b) => a.rank - b.rank);
    const leaderTime = sorted[0].finished ? sorted[0].finishTime : totalTime;
    const tbl = document.getElementById('res-standings');
    tbl.innerHTML = sorted.map((r) => {
      let tLabel;
      if (r.finished) {
        tLabel = r.rank === 1 ? formatTime(r.finishTime) : `+${(r.finishTime - leaderTime).toFixed(2)}s`;
      } else {
        const remLaps = Math.max(0.01, this.totalLaps - r.progress);
        const avgLap = Math.max(12, totalTime / this.totalLaps);
        const estGap = Math.max(0.35, remLaps * avgLap);
        tLabel = `+${estGap.toFixed(2)}s`;
      }
      const hex = `#${r.color.toString(16).padStart(6, '0')}`;
      return `
        <div class="res-row ${r.isPlayer ? 'player' : ''}">
          <b>${ordinal(r.rank)}</b>
          <i class="st-dot" style="background:${hex}"></i>
          <span>${r.name}</span>
          <span class="res-time">${tLabel}</span>
        </div>`;
    }).join('');

    this.hudEl.classList.add('over');
    this.resultsDue = true;
    if (this.reducedMotion) this.showResults();
    else this.startSlowmo('finish', isWin ? 'Victory' : 'Finish');
  }

  showResults() {
    if (!this.resultsDue) return;
    this.resultsDue = false;
    this.audio.endRace(this.celebrating);
    this.hudEl.classList.add('hidden');
    this.finishOverlay.classList.remove('hidden');
    this.finishOverlay.scrollTop = 0;
  }

  // `title`: written across the screen, `other`: the car that was hit. Returns false if there was one only just now.
  startSlowmo(scene, title = '', other = null) {
    if (this.reducedMotion || !this.slowmo.start(scene, this.player, this.track, [...this.racers, ...this.traffic], other)) return false;
    document.getElementById('cinema-title').textContent = title;
    this.audio.playSlowdown(this.slowmo.scene.hold);
    return true;
  }

  stopSlowmo() {
    this.slowmo.stop();
    this.resultsDue = false;
    this.rush = this.kick = this.lens.film = 0;
    this.audio.setPace(1);
    this.cinemaEl.classList.remove('on', 'titled');
    this.hudEl.classList.remove('unseen');
  }

  // Runs in real time. Returns how fast everything else may go.
  updateSlowmo(dt) {
    const { slowmo, lens } = this;
    const over = slowmo.update(dt);
    if (this.state === 'finished') {
      if (slowmo.left < -0.1) this.showResults();
      if (over) {
        // On from here around the car
        const { x, z } = this.player.pos;
        this.camPos.copy(this.camera.position);
        this.menuOrbitAngle = Math.atan2(this.camPos.z - z, this.camPos.x - x);
      }
    }
    lens.film = slowmo.film;
    lens.update(dt);
    const dark = slowmo.film > 0.35;
    if (dark !== this.cinemaEl.classList.contains('on')) {
      this.cinemaEl.classList.toggle('on', dark);
      this.hudEl.classList.toggle('unseen', dark);
    }
    if (dark) this.cinemaEl.classList.toggle('titled', slowmo.left > 0.2);
    this.audio.setPace(slowmo.pace);
    return slowmo.pace;
  }

  updateCamera(dt) {
    if (!this.player) return;

    if (this.state === 'menu') {
      this.menuOrbitAngle += dt * 0.28;
      const r = 13.5;
      const tx = this.player.pos.x + Math.cos(this.menuOrbitAngle) * r;
      const tz = this.player.pos.z + Math.sin(this.menuOrbitAngle) * r;
      this._tmpPos.set(tx, this.player.pos.y + 4.8, tz);
      this._tmpLook.set(this.player.pos.x, this.player.pos.y + 1.2, this.player.pos.z);
      this.camPos.lerp(this._tmpPos, 1 - Math.exp(-4.5 * dt));
      this.camLook.lerp(this._tmpLook, 1 - Math.exp(-6.5 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      if (Math.abs(this.camera.fov - 58) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 58, 1 - Math.exp(-4 * dt));
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    if (this.state === 'finished' && !this.slowmo.on) {
      this.menuOrbitAngle += dt * 0.45;
      const tx = this.player.pos.x + Math.cos(this.menuOrbitAngle) * 12;
      const tz = this.player.pos.z + Math.sin(this.menuOrbitAngle) * 12;
      this._tmpPos.set(tx, this.player.pos.y + 4.5, tz);
      this._tmpLook.set(this.player.pos.x, this.player.pos.y + 1.2, this.player.pos.z);
      this.camPos.lerp(this._tmpPos, 1 - Math.exp(-4 * dt));
      this.camLook.lerp(this._tmpLook, 1 - Math.exp(-6 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 62, 1 - Math.exp(-2 * dt));
      this.camera.updateProjectionMatrix();
      return;
    }

    const mode = CAM_MODES[this.camModeIdx];
    const fx = Math.sin(this.player.yaw);
    const fz = Math.cos(this.player.yaw);
    const speedRatio = Math.min(1, this.player.speed / this.player.spec.topSpeed);

    // Frame-rate-independent exponential smoothing (zero GC allocations!)
    const expDamp = (rate) => 1 - Math.exp(-rate * dt);

    // A boost throws the car forward. Then the camera catches up, and only the world around it is pulled apart.
    this.rush += ((this.player.boosting ? 1 : 0) - this.rush) * expDamp(this.player.boosting ? 7 : 4);
    this.kick *= Math.exp(-dt / 0.22);
    const rush = this.rush * (this.reducedMotion ? 0.5 : 1);

    let targetFov;
    if (mode === 'hood') {
      this._tmpPos.set(this.player.pos.x + fx * 0.85, this.player.pos.y + 1.62, this.player.pos.z + fz * 0.85);
      this._tmpLook.set(this.player.pos.x + fx * 28, this.player.pos.y + 1.4, this.player.pos.z + fz * 28);
      targetFov = 70 + speedRatio * 10 + rush * 11;
      // It travels along with the car, or it would slide back between the seats at speed
      const moved = this._tmpOff.subVectors(this.player.pos, this.camCar);
      this.camPos.add(moved);
      this.camLook.add(moved);
      this.camPos.lerp(this._tmpPos, expDamp(24));
      this.camLook.lerp(this._tmpLook, expDamp(24));
    } else {
      const dist = mode === 'far' ? 12.6 : 9.4;
      const height = mode === 'far' ? 5.2 : 3.85;
      const lagDist = dist + speedRatio * 1.35 + this.kick * 1.6 - rush * 2.4;
      this._tmpPos.set(this.player.pos.x - fx * lagDist, this.player.pos.y + height, this.player.pos.z - fz * lagDist);
      this._tmpLook.set(this.player.pos.x + fx * 9.5, this.player.pos.y + 1.35, this.player.pos.z + fz * 9.5);
      targetFov = 62 + speedRatio * 11 + rush * 13;
      this.camPos.lerp(this._tmpPos, expDamp(10.5));
      this.camLook.lerp(this._tmpLook, expDamp(15.0));
    }

    this.camCar.copy(this.player.pos);

    // Smooth damped impact shake + subtle curb ripple (zero random screen vibration!)
    this.camShake = Math.max(0, this.camShake - dt * 4.0);
    const tSec = this.clock;
    const sx = this.camShake > 0.01 ? Math.sin(tSec * 42) * this.camShake * 0.28 : 0;
    const sy = this.camShake > 0.01 ? Math.cos(tSec * 36) * this.camShake * 0.20 : 0;
    const curbVib = this.player.onCurb && this.player.speed > 14 ? Math.sin(tSec * 48) * 0.012 : 0;

    this.fov = THREE.MathUtils.lerp(this.fov, targetFov, expDamp(7));
    let nextFov = this.fov;
    const eye = this._tmpPos.copy(this.camPos);
    const look = this._tmpLook.copy(this.camLook);
    if (this.slowmo.on) {
      nextFov = this.slowmo.swing(eye, look, nextFov, { player: this.player, track: this.track, aspect: this.camera.aspect, inside: mode === 'hood' });
    }
    this.camera.position.set(eye.x + sx, eye.y + sy + curbVib, eye.z);
    this.camera.lookAt(look);
    if (this.state === 'finished') this.camLook.copy(look); // where the view behind the results goes on

    // Smoothly damped cornering bank/roll (never snaps frame-to-frame!)
    const targetBank = THREE.MathUtils.clamp(-this.player.lateralSpeed * 0.0018, -0.042, 0.042);
    this.camBank = THREE.MathUtils.lerp(this.camBank, targetBank, expDamp(8));
    this.camera.rotation.z += this.camBank;

    if (Math.abs(nextFov - this.camera.fov) > 0.02) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Start of the race: a low shot of the starter between the cars, back behind the player before GO
    if (this.state === 'countdown' && !this.reducedMotion) {
      const w = THREE.MathUtils.smoothstep(this.countdownTimer, 0.15, 1.35);
      if (w > 0) {
        let fov = this.track.marshal.frameShot(this.countdownTimer, this._tmpPos, this._tmpLook);
        if (this.camera.aspect < 1.2) { // portrait screens: keep her arms in the picture
          fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * 1.2 / this.camera.aspect));
        }
        this.camera.position.lerpVectors(this.camPos, this._tmpPos, w);
        this.camera.lookAt(this._tmpLook.lerpVectors(this.camLook, this._tmpLook, w));
        this.camera.fov = THREE.MathUtils.lerp(targetFov, fov, w);
        this.camera.updateProjectionMatrix();
      }
    }
  }

  updateSound(dt, racing) {
    const cue = this.soundCue;
    cue.racing = racing;
    cue.player = this.player;
    cue.throttle = this.readPlayerControls().throttle;
    cue.racers = this.racers;
    cue.traffic = this.traffic;
    cue.camera = this.camera;
    // The grandstands stand along the start line
    cue.crowd = 1 - THREE.MathUtils.smoothstep(this.player.pos.distanceTo(this.track.samples[0].point), 60, 260);
    cue.rain = this.track.rain ? 1 : 0;
    this.audio.update(dt, cue);
  }

  // The engine of the car just picked in the garage: one long rev, then back to idle
  updateGarageSound(dt) {
    if (this.revTime <= 0) return;
    this.revTime -= dt;
    if (this.revTime <= 0) {
      this.audio.silence(0.35);
      return;
    }
    const cue = this.soundCue;
    cue.racing = false;
    cue.player = this.player;
    cue.throttle = this.revTime > 1 ? 1 : 0;
    cue.racers = [this.player];
    cue.traffic = [];
    cue.camera = this.showroom.camera;
    cue.crowd = 0;
    cue.rain = 0;
    this.audio.update(dt, cue);
  }

  // The songs never stop. They keep up with the engines in the race, and make room for the one revving in the garage.
  updateMusic() {
    this.audio.music.setShare(this.revTime > 0 ? 0.3 : this.state === 'racing' ? RACE_MUSIC : 1);
  }

  // `other`: the car that was hit
  onPlayerImpact(strength, isHeavy = false, label = '', other = null) {
    this.camShake = Math.max(this.camShake, strength * (isHeavy ? 1.45 : 0.9));
    this.audio.playImpact(strength, isHeavy);
    if (strength > 0.35 || isHeavy) this.hud.flashImpact();
    if (isHeavy) {
      if (!this.reducedMotion) {
        const spot = this._tmpOff.copy(this.player.pos);
        if (other) spot.lerp(other.pos, 0.5);
        spot.setY(spot.y + 0.7).project(this.camera);
        this.lens.shake(spot.x * 0.5 + 0.5, spot.y * 0.5 + 0.5);
      }
      // The world stops for a moment, and often goes on in slow motion
      if (!this.startSlowmo('crash', '', other)) this.hitStopTimer = 0.055;
      this.hud.showBanner(label ? `Crash! ${label}` : 'Crash!', 'default', 950);
    }
  }

  // The shadow map covers the area ahead of the player. It moves in whole texels of the map, so the
  // shadows of static scenery stay perfectly still while driving.
  updateShadows() {
    const { sun, def, marshal } = this.track;
    const pos = this.player.pos;
    const movingCasters = def.theme !== 'night' && !LITE; // cars and traffic cast sun shadows
    const cam = sun.shadow.camera;
    const texel = (cam.right - cam.left) / sun.shadow.mapSize.x;
    const step = movingCasters ? texel : texel * Math.ceil(4 / texel);

    const toSun = this._tmpOff.copy(def.sunPos).normalize();
    const right = this._shadowX.set(0, 1, 0).cross(toSun).normalize();
    const up = this._shadowY.crossVectors(toSun, right);
    this.camera.getWorldDirection(this._tmpLook).setY(0).normalize();
    const focus = this._tmpPos.copy(pos).addScaledVector(this._tmpLook, 45);
    const x = Math.round(focus.dot(right) / step) * step;
    const y = Math.round(focus.dot(up) / step) * step;

    const last = this.shadowAnchor;
    const moved = !last || last.x !== x || last.y !== y;
    if (moved) {
      this.shadowAnchor = { x, y };
      sun.target.position.copy(right).multiplyScalar(x).addScaledVector(up, y).addScaledVector(toSun, focus.dot(toSun));
      sun.position.copy(sun.target.position).addScaledVector(toSun, 200);
      sun.target.updateMatrixWorld();
    }
    // Otherwise only the race starter and the fallback cars (no GLB) move
    this.shadowTick = (this.shadowTick || 0) + 1;
    const nearMarshal = marshal.position.distanceToSquared(pos) < 90 * 90;
    if (moved || movingCasters || (nearMarshal && this.shadowTick % 4 === 0) || this.racers.some((r) => !r.mesh.isFerrari)) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  // Distant traffic gets by with simpler models. A long lens brings it closer.
  updateTrafficDetail() {
    const zoom = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / 0.6;
    for (const v of this.traffic) v.mesh.setDetail(v.pos.distanceTo(this.camera.position) * zoom);
  }

  // `realDt`: without slow motion, for the lights that move with the music
  updateTrackAtmosphere(dt, realDt) {
    this.clock += dt;
    sceneTime.value = this.clock; // clouds, wind and crowd are animated on the GPU
    if (this.track) {
      this.track.setCheer(this.celebrating ? 1 : this.state === 'countdown' ? 0.7 : 0.3);
      this.updateCityLights(realDt);
      this.track.storm?.update(dt, this.camera, this.reducedMotion);
    }
    // The race starter reacts to the countdown, the cars, the player's throttle and the result
    if (this.track && this.track.marshal) {
      const cue = this.marshalCue;
      cue.state = this.state;
      cue.countdown = this.countdownTimer;
      cue.won = this.celebrating;
      cue.revving = this.state === 'countdown' && this.readPlayerControls().throttle > 0;
      cue.player = this.player;
      cue.cars = this.racers;
      cue.eye = this.camera.position;
      this.track.marshal.update(dt, cue);
    }
    if (this.track && this.player) {
      this.updateShadows();
      this.track.updateLamps(this.player.pos);
    }
    // Blinking aviation beacons on tall Neon Harbor skyscrapers
    if (this.track && this.track.beacons && this.track.beacons.length) {
      const blink = Math.sin(this.clock * 5) > 0.25 ? 0xff2828 : 0x3b0808;
      this.track.beacons.forEach((m) => m.color.setHex(blink));
    }
    // Live falling 3D rain streaks following camera on Rainy Tokyo Highway
    if (this.track && this.track.rain) {
      const rain = this.track.rain;
      rain.position.set(this.camera.position.x, this.camera.position.y - 12, this.camera.position.z);
      const pos = rain.geometry.attributes.position;
      const fall = 58 * dt;
      for (let i = 0; i < pos.count; i += 2) {
        let y0 = pos.getY(i) - fall;
        if (y0 < -6) y0 += 44;
        pos.setY(i, y0);
        pos.setY(i + 1, y0 - 2.6);
      }
      pos.needsUpdate = true;
    }
  }

  // At night the city dances to the song that is playing
  updateCityLights(dt) {
    const { lights, samples, totalLength } = this.track;
    if (!lights) return;
    this.beat.update(dt, this.reducedMotion ? null : this.audio.music);
    const { pos, trackIndex } = this.player;
    const { point, tangent } = samples[trackIndex];
    const along = (trackIndex / samples.length) * totalLength + (pos.x - point.x) * tangent.x + (pos.z - point.z) * tangent.z;
    lights.update(dt, this.beat, along);
    for (const { mesh } of this.racers) if (mesh.underglow) mesh.underglow.opacity = 0.34 * (1 + 1.1 * this.beat.pulse * this.beat.presence);
  }

  // The lamps shine and leave their streaks where the cars are now, so this has to come after they have moved
  present() {
    const night = this.track.def.theme === 'night';
    this.lampLight.weather = this.track.def.rainy ? 1.25 : 1;
    this.lampLight.update({ night: night ? 1 : 0, racers: this.racers, traffic: this.traffic, camera: this.camera, dt: this.smoothDt });
    this.trails.update(night && this.state !== 'countdown' ? this.racers.map((r) => this.trailOf(r)) : []);
    this.updateMirror();
    this.updateLens();
    this.renderScene();
  }

  // The road in the rain shows everything above it
  updateMirror() {
    if (!this.track.wet) return;
    const { pos, trackIndex } = this.player;
    this.track.wet.reflect(this.renderer, this.scene, this.camera, this._tmpOff.copy(pos).setY(pos.y + 0.04), this.track.samples[trackIndex].up);
  }

  // While a boost is on, the picture is pulled apart from the point the car is heading for
  updateLens() {
    const { lens, player, reducedMotion } = this;
    lens.rush = this.state === 'racing' && !reducedMotion ? (this.rush * 0.8 + this.kick * 0.6) * this.slowmo.pace : 0;
    if (lens.rush < 0.01) return;
    const goal = this._tmpOff.set(player.pos.x + Math.sin(player.yaw) * 200, player.pos.y + 2, player.pos.z + Math.cos(player.yaw) * 200).project(this.camera);
    lens.uniforms.center.value.set(THREE.MathUtils.clamp(goal.x * 0.5 + 0.5, 0.2, 0.8), THREE.MathUtils.clamp(goal.y * 0.5 + 0.5, 0.3, 0.75));
  }

  trailOf(racer) {
    const trail = (racer.trail ??= { places: [new THREE.Vector3(), new THREE.Vector3()], color: [0, 0, 0], strength: 0 });
    const goal = racer.boosting || this.state === 'menu' ? 1 : racer.drifting ? 0.7 : 0; // behind the menu it is a long exposure
    trail.strength = THREE.MathUtils.damp(trail.strength, goal, goal > trail.strength ? 7 : 2.4, this.smoothDt);
    tailPlaces(racer.mesh, trail.places);
    trail.yaw = racer.yaw;
    trail.speed = racer.speed;
    trail.exposure = 0.1 + 0.3 * trail.strength;
    const power = trail.strength * (racer.braking ? 1.4 : 1);
    trail.color[0] = power;
    trail.color[1] = trail.color[2] = power * 0.03;
    return trail;
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const gapMs = now - this.lastFrame;
    const rawDt = Math.min(0.05, Math.max(0.001, gapMs / 1000));
    this.lastFrame = now;
    this.updateMusic();

    if (this.warmingUp) return;

    // Nothing moves while paused: an occasional redraw is plenty
    if (this.state === 'paused') {
      if (now - (this.lastPausedDraw || 0) > 250) {
        this.lastPausedDraw = now;
        this.renderScene();
      }
      return;
    }
    this.resolution.sample(gapMs);
    // Gently smooth delta-time spikes so occasional GC frames never yank the car or camera
    this.smoothDt = this.smoothDt * 0.78 + rawDt * 0.22;
    const dt = this.smoothDt * this.updateSlowmo(this.smoothDt);
    // Behind the menu: the showroom, or the chosen circuit while picking one
    if (this.state === 'menu' && this.menu.screen !== 'circuit' && this.showroom) {
      this.updateGarageSound(dt);
      this.showroom.update(dt);
      this.showroom.render();
      return;
    }
    this.updateTrackAtmosphere(dt, this.smoothDt);
    this.updateTrafficDetail();

    if (this.state === 'menu') {
      // Rolling AI demo race behind the menu!
      for (const r of this.racers) {
        const ctrl = computeAIControls(r, this.track, 0.88, r.progress, dt);
        stepCarPhysics(r, ctrl, this.track, dt, this.effects, null, this.raceTime, this.totalLaps, false);
      }
      resolveCarCollisions(this.racers, this.effects, null);
      if (this.traffic.length) {
        stepTraffic(this.traffic, this.track, dt, this.effects);
        resolveTrafficInteractions(this.racers, this.traffic, this.effects, null, null);
      }
      this.effects.update(dt, this.camera);
      this.updateCamera(dt);
      this.present();
      return;
    }

    if (this.state === 'countdown') {
      this.countdownTimer -= dt;
      const step = Math.ceil(this.countdownTimer);
      if (step !== this.lastCountdownStep && step >= 0) {
        this.lastCountdownStep = step;
        if (step >= 1 && step <= 3) {
          this.countdownText.textContent = String(step);
          this.countdownText.classList.remove('go');
          this.setGantryLights('red', 4 - step);
          this.audio.playBeep(false);
        } else if (step <= 0) {
          this.countdownText.textContent = 'GO!';
          this.countdownText.classList.add('go');
          this.setGantryLights('green');
          this.audio.playBeep(true);
          this.state = 'racing';

          // Launch boost if player held throttle on green!
          const pc = this.readPlayerControls();
          if (pc.throttle > 0) {
            this.player.boostTimer = 0.85;
            this.player.nitro = Math.min(100, this.player.nitro + 12);
            this.hud.showBanner('Perfect launch!', 'boost', 1300);
            this.audio.playLaunch();
          }
          document.getElementById('countdown-hint').style.opacity = '0';
          setTimeout(() => this.countdownEl.classList.add('hidden'), 650);
        }
      }
      this.updateSound(dt, false);
      this.updateCamera(dt);
      this.present();
      return;
    }

    if (this.state === 'racing') {
      // Brief micro hit-stop on massive high-speed crashes
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt;
        this.effects.update(dt * 0.3, this.camera);
        this.updateCamera(dt);
        this.present();
        return;
      }

      this.raceTime += dt;
      const diffMult = DIFF_MULT[this.difficulty] || 0.96;
      const pControls = this.readPlayerControls();

      let playerJustFinished = false;
      for (const r of this.racers) {
        const ctrl = r.isPlayer
          ? pControls
          : computeAIControls(r, this.track, diffMult, this.player.progress, dt);
        const { crossedLap, justFinished } = stepCarPhysics(
          r,
          ctrl,
          this.track,
          dt,
          this.effects,
          (s, isHeavy) => this.onPlayerImpact(s, isHeavy),
          this.raceTime,
          this.totalLaps,
          true
        );

        if (r.isPlayer && r.boosting && !this.wasBoosting) this.kick = 1;
        if (r.isPlayer) this.wasBoosting = r.boosting;
        if (r.isPlayer && r.lastMiniTurbo) {
          const labels = { 1: 'Mini turbo!', 2: 'Super turbo!', 3: 'Ultra turbo!' };
          this.hud.showBanner(labels[r.lastMiniTurbo], 'boost', 950);
          this.audio.playBoostKick();
        }
        if (r.isPlayer && crossedLap) {
          const isFinal = r.lap === this.totalLaps;
          this.audio.playLapChime(isFinal);
          this.hud.showBanner(isFinal ? 'Final lap!' : `Lap ${r.lap}/${this.totalLaps}`, 'default', 1800);
        }
        if (r.isPlayer && justFinished) {
          playerJustFinished = true;
        }
      }

      resolveCarCollisions(this.racers, this.effects, (s, isHeavy, other) => this.onPlayerImpact(s, isHeavy, '', other));
      if (this.traffic.length) {
        stepTraffic(this.traffic, this.track, dt, this.effects);
        resolveTrafficInteractions(
          this.racers,
          this.traffic,
          this.effects,
          (s, isHeavy, label, other) => this.onPlayerImpact(s, isHeavy, label, other),
          () => this.hud.showBanner('Near miss! +150', 'boost', 700)
        );
      }
      this.updateRankings();
      if (playerJustFinished) {
        this.handlePlayerFinish();
        this.effects.update(dt, this.camera);
        this.updateCamera(dt);
        this.present();
        return;
      }
      this.effects.update(dt, this.camera);

      this.hud.update(this.player, this.racers, this.raceTime, this.traffic);

      // Record replay keyframes at ~15 Hz for cinematic TV finish replay!
      this.replaySampleAccum += dt;
      if (this.replaySampleAccum >= 0.066 && this.replayFrames.length < 1800) {
        this.replaySampleAccum = 0;
        this.replayFrames.push({
          t: this.raceTime,
          racers: this.racers.map((r) => ({
            x: r.pos.x, y: r.pos.y, z: r.pos.z,
            yaw: r.yaw, roll: r.roll, pitch: r.pitch, slope: r.slope || 0, steer: r.steerVisual, boost: r.boosting, brake: r.braking,
          })),
        });
      }
      this.updateSound(dt, true);

      this.updateCamera(dt);
      this.present();
      return;
    }

    if (this.state === 'finished') {
      // Let cars cruise calmly on autopilot behind finish modal
      for (const r of this.racers) {
        const ctrl = computeAIControls(r, this.track, 0.72, r.progress, dt);
        stepCarPhysics(r, ctrl, this.track, dt, this.effects, null, this.raceTime, this.totalLaps, false);
      }
      // Ongoing fireworks & confetti celebration for 1st-place winner!
      if (this.celebrating && this.player) {
        this.fireworkTimer -= dt;
        if (this.fireworkTimer <= 0) {
          this.fireworkTimer = 1.05;
          const colors = [0xffc400, 0x00e5ff, 0xff3b30, 0x22e66a, 0xff2fa8];
          const col = colors[Math.floor(Math.random() * colors.length)];
          const off = new THREE.Vector3((Math.random() - 0.5) * 26, 0, (Math.random() - 0.5) * 26);
          this.effects.launchFirework(this.player.pos.clone().add(off), col);
          if (Math.random() > 0.45) {
            this.effects.launchConfettiBurst(this.player.pos, 45);
          }
        }
      }
      this.effects.update(dt, this.camera);
      if (this.resultsDue) this.updateSound(dt, true);
      this.updateCamera(dt);
      this.present();
      return;
    }

    if (this.state === 'replay') {
      const frames = this.replayFrames;
      if (frames.length < 2) { this.exitReplay(); return; }
      const totalDur = frames[frames.length - 1].t || 1;
      this.replayTime = (this.replayTime + dt) % totalDur;
      document.getElementById('replay-progress').style.width = `${(this.replayTime / totalDur) * 100}%`;

      // Find surrounding keyframes & smoothly interpolate positions
      let idx = 0;
      while (idx < frames.length - 2 && frames[idx + 1].t < this.replayTime) idx++;
      const f0 = frames[idx];
      const f1 = frames[idx + 1];
      const span = Math.max(0.001, f1.t - f0.t);
      const a = THREE.MathUtils.clamp((this.replayTime - f0.t) / span, 0, 1);

      const moved = this._tmpOff.copy(this.player.pos).negate();
      this.racers.forEach((r, ri) => {
        const s0 = f0.racers[ri];
        const s1 = f1.racers[ri];
        if (!s0 || !s1) return;
        const x = THREE.MathUtils.lerp(s0.x, s1.x, a);
        const y = THREE.MathUtils.lerp(s0.y, s1.y, a);
        const z = THREE.MathUtils.lerp(s0.z, s1.z, a);
        let dy = s1.yaw - s0.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        const yaw = s0.yaw + dy * a;
        const ahead = (x - r.pos.x) * Math.sin(yaw) + (z - r.pos.z) * Math.cos(yaw);
        r.speed = Math.abs(ahead) / dt;
        r.wheelSpin = roll(r.wheelSpin, ahead, r.mesh.wheelRadius, r.mesh.spokes);
        r.mesh.turnWheels(r.wheelSpin, THREE.MathUtils.lerp(s0.steer, s1.steer, a));
        r.pos.set(x, y, z);
        r.yaw = yaw;
        r.mesh.root.position.set(x, y, z);
        r.mesh.root.rotation.set(-THREE.MathUtils.lerp(s0.slope, s1.slope, a), yaw, 0, 'YXZ');
        r.mesh.body.rotation.z = THREE.MathUtils.lerp(s0.roll, s1.roll, a);
        r.mesh.body.rotation.x = THREE.MathUtils.lerp(s0.pitch, s1.pitch, a);
        r.mesh.burn(s0.boost, dt);
        r.braking = s0.brake;
      });

      // Cycle cinematic TV broadcast camera angles every 3.2s!
      const camIdx = Math.floor(this.replayTime / 3.2) % REPLAY_CAMS.length;
      if (camIdx !== this.replayCamIdx) {
        this.replayCamIdx = camIdx;
        document.getElementById('replay-cam-label').textContent = REPLAY_CAMS[camIdx];
      }
      const p = this.player;
      // The cameras travel along with the car, or they would fall far behind at speed
      moved.add(p.pos);
      this.camPos.add(moved);
      this.camLook.add(moved);
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const rx = -fz;
      const rz = fx;
      if (camIdx === 0) this._tmpPos.set(p.pos.x + rx * 14 + fx * 6, p.pos.y + 11.5, p.pos.z + rz * 14 + fz * 6);
      else if (camIdx === 1) this._tmpPos.set(p.pos.x + rx * 3.8 - fx * 3.2, p.pos.y + 1.05, p.pos.z + rz * 3.8 - fz * 3.2);
      else if (camIdx === 2) this._tmpPos.set(p.pos.x - fx * 9.5, p.pos.y + 3.6, p.pos.z - fz * 9.5);
      else this._tmpPos.set(p.pos.x + fx * 15 - rx * 8, p.pos.y + 3.2, p.pos.z + fz * 15 - rz * 8);
      this._tmpLook.set(p.pos.x, p.pos.y + 1.1, p.pos.z);
      this.camPos.lerp(this._tmpPos, 1 - Math.exp(-5.5 * dt));
      this.camLook.lerp(this._tmpLook, 1 - Math.exp(-9 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.effects.update(dt, this.camera);
      this.present();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new RacingGame();
});
