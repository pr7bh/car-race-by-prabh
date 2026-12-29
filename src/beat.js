// Listens to the song that is playing, so that the city lights can move with it

export const BANDS = 8; // from the bass to the cymbals
const LOWEST = 45; // Hz
const HIGHEST = 9000;
export const QUIETEST = -66; // dB, the range of the analyser
export const LOUDEST = -8;

const loudness = (byte) => 10 ** ((QUIETEST + (byte / 255) * (LOUDEST - QUIETEST)) / 20);

export class Beat {
  constructor() {
    this.pulse = 0; // 0..1, jumps up with a bass hit and fades with it
    this.levels = new Float32Array(BANDS); // 0..1 each
    this.presence = 0; // 0..1, fades out with the music. All lights are steady without it.
    this.peak = 0.02;
    this.hold = 0;
    this.ranges = Array.from({ length: BANDS }, () => ({ low: 120, high: 160 }));
  }

  // `music`: null if the lights should be steady
  update(dt, music) {
    const spectrum = music?.spectrum() ?? null;
    const heard = spectrum !== null;
    this.presence += ((heard ? 1 : 0) - this.presence) * (1 - Math.exp(-dt / 0.6));
    if (!heard) {
      this.pulse *= Math.exp(-dt / 0.3);
      for (let i = 0; i < BANDS; i++) this.levels[i] *= Math.exp(-dt / 0.3);
      return;
    }

    // The bass, compared with its loudest hit of the last seconds
    const { binWidth } = music;
    let bass = 0;
    const from = Math.max(1, Math.round(40 / binWidth));
    const to = Math.max(from, Math.round(120 / binWidth));
    for (let i = from; i <= to; i++) bass = Math.max(bass, loudness(spectrum[i]));
    this.peak = Math.max(bass, 0.01, this.peak * Math.exp(-dt / 9));
    // It holds for a moment, so that the lights stay on in a fast roll instead of flickering
    const hit = bass / this.peak;
    this.hold = hit >= this.pulse ? 0.11 : this.hold - dt;
    this.pulse = Math.max(hit, this.hold > 0 ? this.pulse : this.pulse * Math.exp(-dt / 0.18));

    // Every band between its own quietest and loudest moments
    for (let i = 0; i < BANDS; i++) {
      const start = Math.max(1, Math.floor((LOWEST * (HIGHEST / LOWEST) ** (i / BANDS)) / binWidth));
      const end = Math.max(start, Math.floor((LOWEST * (HIGHEST / LOWEST) ** ((i + 1) / BANDS)) / binWidth) - 1);
      let value = 0;
      for (let k = start; k <= end; k++) value += spectrum[k];
      value /= end - start + 1;
      const range = this.ranges[i];
      range.low = Math.min(value, range.low + (value - range.low) * (1 - Math.exp(-dt / 5)));
      range.high = Math.max(value, range.high + (value - range.high) * (1 - Math.exp(-dt / 7)));
      const level = Math.max(0, (value - range.low) / Math.max(24, range.high - range.low));
      const tau = level > this.levels[i] ? 0.035 : 0.2;
      this.levels[i] += (level - this.levels[i]) * (1 - Math.exp(-dt / tau));
    }
  }
}
