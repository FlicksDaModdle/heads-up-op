export type TiltAction = 'correct' | 'pass';

export type TiltSensitivity = 'low' | 'normal' | 'high';

/** Degrees needed to fire, and to count as back to neutral, per setting. */
export const tiltPresets: Record<TiltSensitivity, { trigger: number; rearm: number }> = {
  low: { trigger: 50, rearm: 20 },
  normal: { trigger: 40, rearm: 15 },
  high: { trigger: 30, rearm: 12 },
};

const DEG = 180 / Math.PI;

/**
 * Turns accelerometer readings (in g, Android sign convention: z = +1 with
 * the screen facing up) into "correct" / "pass" gestures.
 *
 * Held sideways against the forehead, the screen faces outwards. We track
 * the pitch: how far the screen has turned towards the floor (negative) or
 * the ceiling (positive), from atan2(z, |x,y|). Using an angle rather than
 * raw Z means a steady push in any direction doesn't move it.
 *
 * To stay accurate while the player laughs, nods or bumps the phone:
 * - Samples taken while the phone is being jolted (total acceleration far
 *   from 1 g) are trusted less, since they don't point at the floor.
 * - A tilt has to stay past the trigger for a few samples before it fires,
 *   so a single spike never counts.
 * - The pitch is measured from a baseline captured when the round starts,
 *   and the baseline slowly follows the player's resting pose while they
 *   hold still, so drifting posture over a round doesn't bias one side.
 * After a gesture fires, the phone must come back near the baseline before
 * the next one can fire.
 */
export class TiltDetector {
  /** Degrees past the baseline that count as a tilt. */
  readonly trigger: number;
  /** Degrees from the baseline that count as "back to neutral". */
  readonly rearm: number;
  /** Low-pass filter weight given to a steady sample (0..1]. */
  readonly smoothing: number;
  /** |pitch| below which the phone counts as held upright (to start). */
  readonly upright: number;
  /** Largest baseline accepted, so a phone lying flat can't calibrate. */
  readonly maxBaseline: number;
  /** Consecutive samples past the trigger needed to fire. */
  readonly dwell: number;
  /** How quickly the baseline follows the resting pose (per sample). */
  readonly drift: number;

  private pitch: number | null = null;
  private baseline = 0;
  private armed = false;
  private past = 0;

  constructor({
    trigger = tiltPresets.normal.trigger,
    rearm = tiltPresets.normal.rearm,
    smoothing = 0.45,
    upright = 30,
    maxBaseline = 25,
    dwell = 2,
    drift = 0.005,
  } = {}) {
    this.trigger = trigger;
    this.rearm = rearm;
    this.smoothing = smoothing;
    this.upright = upright;
    this.maxBaseline = maxBaseline;
    this.dwell = dwell;
    this.drift = drift;
  }

  /** Smoothed pitch in degrees, or null before the first sample. */
  get angle(): number | null {
    return this.pitch;
  }

  get isUpright(): boolean {
    return this.pitch !== null && Math.abs(this.pitch) < this.upright;
  }

  private clampBaseline(p: number): number {
    return Math.max(-this.maxBaseline, Math.min(this.maxBaseline, p));
  }

  /** Uses the current pose as neutral and waits for it before firing. */
  calibrate(): void {
    this.baseline = this.clampBaseline(this.pitch ?? 0);
    this.armed = false;
    this.past = 0;
  }

  /** Requires the phone to return to neutral before the next gesture. */
  reset(): void {
    this.armed = false;
    this.past = 0;
  }

  addSample(x: number, y: number, z: number): TiltAction | null {
    const g = Math.hypot(x, y, z);
    if (g < 0.05) return null; // free fall or a bad reading: no direction
    const raw = Math.atan2(z, Math.hypot(x, y)) * DEG;

    // Full weight within 0.15 g of gravity, fading to a tenth by 0.5 g off.
    const jolt = Math.abs(g - 1);
    const trust = Math.max(0.1, Math.min(1, 1 - (jolt - 0.15) / 0.35));
    const p =
      this.pitch === null ? raw : this.pitch + this.smoothing * trust * (raw - this.pitch);
    this.pitch = p;
    const rel = p - this.baseline;

    if (!this.armed) {
      if (Math.abs(rel) < this.rearm) this.armed = true;
      return null;
    }
    if (Math.abs(rel) < this.rearm) {
      // Resting: let the baseline follow the player's posture.
      this.baseline = this.clampBaseline(this.baseline + this.drift * rel);
    }
    if (Math.abs(rel) < this.trigger) {
      this.past = 0;
      return null;
    }
    this.past += 1;
    if (this.past < this.dwell) return null;
    this.armed = false;
    this.past = 0;
    return rel < 0 ? 'correct' : 'pass';
  }
}
