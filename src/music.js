import { LOUDEST, QUIETEST } from './beat.js';

// The songs in src/music play one after the other, over and over, in the menus and in the race.
// Put other files into that folder to change them. Without any, there is no music.
const SONGS = Object.values(import.meta.glob('./music/*.{mp3,m4a,ogg}', { eager: true, query: '?url', import: 'default' }));

const LEVEL = 0.4; // songs are mastered a lot louder than the engines
const FADE_IN = 0.5; // seconds until about two thirds are there
const FADE_OUT = 0.15;

export class Music {
  constructor() {
    this.share = 0; // 0: off, 1: as in the menu
    this.muted = false;
    this.level = 0;
    this.player = null;
  }

  // The songs are streamed, so they don't slow down the loading screen or fill up the memory
  connect(ctx, output) {
    if (!SONGS.length) return;
    this.ctx = ctx;
    this.player = new Audio();
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    const source = ctx.createMediaElementSource(this.player);
    source.connect(this.gain).connect(output);
    // For lights that move with the song
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0;
    this.analyser.minDecibels = QUIETEST;
    this.analyser.maxDecibels = LOUDEST;
    this.bytes = new Uint8Array(this.analyser.frequencyBinCount);
    source.connect(this.analyser);

    this.song = Math.floor(Math.random() * SONGS.length); // not the same one first on every visit
    this.failed = 0;
    this.player.src = SONGS[this.song];
    this.player.addEventListener('playing', () => { this.failed = 0; });
    this.player.addEventListener('ended', () => this.#next());
    this.player.addEventListener('error', () => {
      if (++this.failed < SONGS.length) this.#next();
    });
    this.#fade();
  }

  // Called every frame
  setShare(share) {
    if (share === this.share) return;
    this.share = share;
    this.#fade();
  }

  setMuted(muted) {
    this.muted = muted;
    this.#fade();
  }

  // How strong each frequency of the song is right now, or null while there is nothing to hear
  spectrum() {
    if (!this.analyser || !this.level || this.player.paused) return null;
    this.analyser.getByteFrequencyData(this.bytes);
    return this.bytes;
  }

  // The step from one of them to the next, in Hz
  get binWidth() {
    return this.ctx.sampleRate / this.analyser.fftSize;
  }

  // Browsers refuse to play before the first click, tap or key press, so each of them tries again
  resume() {
    const { player } = this;
    if (!this.level || document.hidden || !(player.paused || player.error)) return;
    if (player.error) player.load(); // the connection may be back
    player.play().catch(() => {});
  }

  // A song that was stopped goes on from the same place
  pause() {
    this.player?.pause();
  }

  #fade() {
    const level = this.muted ? 0 : LEVEL * this.share;
    if (!this.player || level === this.level) return;
    const t = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setTargetAtTime(level, t, level > this.level ? FADE_IN : FADE_OUT);
    this.level = level;
    clearTimeout(this.pauseTimer);
    if (level) this.resume();
    else this.pauseTimer = setTimeout(() => this.pause(), FADE_OUT * 5000);
  }

  #next() {
    this.song = (this.song + 1) % SONGS.length;
    this.player.src = SONGS[this.song];
    this.resume();
  }
}
