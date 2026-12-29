// Adaptive resolution: if the GPU cannot hold ~60 FPS the 3D canvas is rendered at a slightly lower
// resolution (HUD text stays sharp), and it is raised again once there is headroom.

const WINDOW_MS = 1000; // average frame times over one second before judging them
const SLOW_MS = 18.5;   // below ~54 FPS
const FAST_MS = 17.2;   // holding 60 FPS or better
const STEP = 0.82;

export class AdaptiveResolution {
  constructor(renderer, maxRatio) {
    this.renderer = renderer;
    this.full = maxRatio;
    this.max = maxRatio;
    this.min = Math.max(0.7, maxRatio * 0.55);
    this.ratio = maxRatio;
    this.raises = 0;
    this.slow = 0;
    this.fast = 0;
    this.trial = null;
    this.failures = 0;
    this.resetWindow();
    renderer.setPixelRatio(maxRatio);
  }

  resetWindow() {
    this.time = 0;
    this.frames = 0;
  }

  apply(ratio) {
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
  }

  // Soft scenes look the same with fewer pixels. A reduction made so far carries over.
  limit(max) {
    max = Math.min(max, this.full);
    if (max === this.max) return;
    const share = this.ratio / this.max;
    this.max = max;
    this.apply(Math.max(Math.min(this.min, max), max * share));
  }

  // Call once per frame, before rendering (resizing clears the canvas)
  sample(gapMs) {
    if (gapMs > 250) return this.resetWindow(); // tab switch or loading, not a slow GPU
    this.time += gapMs;
    this.frames += 1;
    if (this.time < WINDOW_MS) return;
    const avg = this.time / this.frames;
    this.resetWindow();

    if (this.trial) {
      // First window after a change settles, the second one is judged
      if (this.trial.settling) {
        this.trial.settling = false;
        return;
      }
      const { before, previous } = this.trial;
      this.trial = null;
      if (avg > before * 0.95) {
        // Fewer pixels did not help (CPU-bound, or the browser caps FPS): keep the sharper image
        this.failures += 1;
        this.apply(previous);
        this.slow = 0;
        return;
      }
    }

    this.slow = avg > SLOW_MS ? this.slow + 1 : 0;
    this.fast = avg < FAST_MS ? this.fast + 1 : 0;

    if (this.slow >= 2 && this.ratio > this.min && this.failures < 2) {
      const previous = this.ratio;
      this.trial = { before: avg, previous, settling: true };
      this.apply(Math.max(this.min, previous * STEP));
      this.slow = 0;
    } else if (this.fast >= 10 && this.ratio < this.max && this.raises < 2) {
      this.raises += 1; // limited, so the resolution never see-saws during a race
      this.apply(Math.min(this.max, this.ratio / STEP));
      this.fast = 0;
    }
  }

  // A new track has a different cost: allow full resolution to be tried again
  reset() {
    this.raises = 0;
    this.failures = 0;
    this.trial = null;
    this.slow = 0;
    this.fast = 0;
    this.resetWindow();
  }
}
