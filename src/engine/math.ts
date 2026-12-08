/** Clamp `value` into the inclusive range between `min` and `max`. */
export function clamp(value: number, min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (Number.isNaN(value)) return Number.isFinite(lo) ? lo : 0;
  return Math.min(hi, Math.max(lo, value));
}

/** Linear blend from `a` to `b`. `t` is not clamped. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Where `value` sits between `a` and `b`. Returns 0 when the span is empty. */
export function inverseLerp(a: number, b: number, value: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(value) || a === b) return 0;
  return (value - a) / (b - a);
}

/**
 * Map `value` from the input range onto the output range.
 * The result is clamped to the output interval in either direction.
 */
export function remap(
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
  value: number,
): number {
  return clamp(lerp(outMin, outMax, inverseLerp(inMin, inMax, value)), outMin, outMax);
}

/** Quintic ease-out. 0 and 1 stay put. */
export function easeOutQuint(t: number): number {
  return 1 - (1 - t) ** 5;
}

/** Symmetric cubic ease. 0 and 1 stay put. */
export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/**
 * Advance a 1D spring one frame toward `target`.
 * `dt` is clamped and integrated in stable substeps. The input state is not mutated.
 */
export function stepSpring(
  state: { value: number; velocity: number },
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): { value: number; velocity: number } {
  if (!Number.isFinite(state.value) || !Number.isFinite(state.velocity) || !Number.isFinite(target)) {
    return { value: Number.isFinite(target) ? target : 0, velocity: 0 };
  }

  const k = Number.isFinite(stiffness) && stiffness > 0 ? stiffness : 0;
  const c = Number.isFinite(damping) && damping > 0 ? damping : 0;
  const frame = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1 / 15) : 0;
  if (frame === 0 || (k === 0 && c === 0)) {
    return { value: state.value, velocity: state.velocity };
  }

  const omega = Math.sqrt(k);
  const maxStep = omega > 0 ? Math.min(1 / 120, 0.45 / omega) : 1 / 120;
  let value = state.value;
  let velocity = state.velocity;
  let remaining = frame;
  let guard = 0;
  while (remaining > 1e-8 && guard < 240) {
    const h = Math.min(maxStep, remaining);
    const accel = -k * (value - target) - c * velocity;
    velocity += accel * h;
    value += velocity * h;
    remaining -= h;
    guard += 1;
  }

  if (!Number.isFinite(value) || !Number.isFinite(velocity)) {
    return { value: target, velocity: 0 };
  }
  return { value, velocity };
}

/** Point on a quadratic Bézier at `t`. `p1` is the control point. */
export function sampleQuadraticBezier(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/**
 * Centripetal Catmull-Rom spline (`alpha = 0.5`) evaluating between `p1` and `p2`.
 * Passes cleanly through `p1` at `t = 0` and `p2` at `t = 1` with zero loop artifacts.
 */
export function sampleCatmullRom(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  const clamped = clamp(t, 0, 1);
  if (clamped <= 0) return { x: p1.x, y: p1.y };
  if (clamped >= 1) return { x: p2.x, y: p2.y };

  const knotStep = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.max(1e-4, Math.hypot(b.x - a.x, b.y - a.y) ** 0.5);

  const t0 = 0;
  const t1 = t0 + knotStep(p0, p1);
  const t2 = t1 + knotStep(p1, p2);
  const t3 = t2 + knotStep(p2, p3);
  const u = lerp(t1, t2, clamped);

  const mix = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    ka: number,
    kb: number,
  ) => {
    const s = (u - ka) / (kb - ka);
    return { x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s) };
  };

  const a1 = mix(p0, p1, t0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, t0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
}

/**
 * Reveal a prefix of `text` as `progress` moves from 0 to 1.
 * Uses code points so emoji stay intact. Progress is clamped.
 */
export function sliceTextByProgress(text: string, progress: number): string {
  if (text.length === 0) return '';
  const t = clamp(progress, 0, 1);
  if (t >= 1) return text;
  const chars = Array.from(text);
  const count = Math.floor(chars.length * t + 1e-8);
  return chars.slice(0, count).join('');
}
