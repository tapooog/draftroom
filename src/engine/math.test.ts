import { describe, expect, it } from 'vitest';
import {
  clamp,
  easeInOutCubic,
  easeOutQuint,
  inverseLerp,
  lerp,
  remap,
  sampleCatmullRom,
  sampleQuadraticBezier,
  sliceTextByProgress,
  stepSpring,
} from './math';

describe('clamp', () => {
  it('keeps values inside the range and pins the ends', () => {
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(4, 0, 10)).toBe(4);
    expect(clamp(12, 0, 10)).toBe(10);
  });

  it('accepts a reversed range', () => {
    expect(clamp(5, 10, 0)).toBe(5);
    expect(clamp(-2, 10, 0)).toBe(0);
    expect(clamp(14, 10, 0)).toBe(10);
  });

  it('falls back to the lower bound for non-finite values', () => {
    expect(clamp(Number.NaN, 2, 8)).toBe(2);
    expect(clamp(Number.POSITIVE_INFINITY, -3, 3)).toBe(3);
  });
});

describe('lerp', () => {
  it('blends and extrapolates', () => {
    expect(lerp(0, 10, 0)).toBe(0);
    expect(lerp(0, 10, 1)).toBe(10);
    expect(lerp(0, 10, 0.25)).toBe(2.5);
    expect(lerp(0, 10, 1.5)).toBe(15);
  });
});

describe('inverseLerp', () => {
  it('returns the normalized position', () => {
    expect(inverseLerp(0, 10, 5)).toBe(0.5);
    expect(inverseLerp(10, 0, 5)).toBe(0.5);
    expect(inverseLerp(0, 10, 15)).toBe(1.5);
  });

  it('returns 0 when the span is empty or non-finite', () => {
    expect(inverseLerp(4, 4, 4)).toBe(0);
    expect(inverseLerp(0, 1, Number.NaN)).toBe(0);
  });
});

describe('remap', () => {
  it('maps a value between ranges', () => {
    expect(remap(0, 10, 0, 100, 2.5)).toBe(25);
    expect(remap(0, 1, 10, 0, 0.25)).toBe(7.5);
  });

  it('clamps to the output interval in either direction', () => {
    expect(remap(0, 1, 0, 100, 2)).toBe(100);
    expect(remap(0, 1, 0, 100, -1)).toBe(0);
    expect(remap(0, 1, 100, 0, 2)).toBe(0);
    expect(remap(0, 1, 100, 0, -1)).toBe(100);
  });

  it('returns the output start when the input span is empty', () => {
    expect(remap(5, 5, 20, 40, 5)).toBe(20);
  });
});

describe('easeOutQuint', () => {
  it('holds the endpoints and finishes most of the curve early', () => {
    expect(easeOutQuint(0)).toBe(0);
    expect(easeOutQuint(1)).toBe(1);
    expect(easeOutQuint(0.5)).toBeCloseTo(0.96875, 8);
  });
});

describe('easeInOutCubic', () => {
  it('is symmetric around the midpoint', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 8);
    expect(easeInOutCubic(0.25)).toBeCloseTo(0.0625, 8);
    expect(easeInOutCubic(0.75)).toBeCloseTo(0.9375, 8);
  });
});

describe('stepSpring', () => {
  it('does not mutate the previous state', () => {
    const state = { value: 0, velocity: 1 };
    const next = stepSpring(state, 10, 120, 20, 1 / 60);
    expect(state).toEqual({ value: 0, velocity: 1 });
    expect(next).not.toBe(state);
  });

  it('moves toward the target on the first step', () => {
    const next = stepSpring({ value: 0, velocity: 0 }, 10, 200, 20, 1 / 60);
    expect(next.value).toBeGreaterThan(0);
    expect(next.value).toBeLessThan(10);
  });

  it('converges on the target', () => {
    let state = { value: 0, velocity: 0 };
    const stiffness = 180;
    const damping = 2 * Math.sqrt(stiffness);
    for (let i = 0; i < 240; i += 1) {
      state = stepSpring(state, 10, stiffness, damping, 1 / 60);
    }
    expect(state.value).toBeCloseTo(10, 2);
    expect(Math.abs(state.velocity)).toBeLessThan(0.05);

    let above = { value: 25, velocity: 0 };
    for (let i = 0; i < 240; i += 1) {
      above = stepSpring(above, 10, stiffness, damping, 1 / 60);
    }
    expect(above.value).toBeCloseTo(10, 2);
  });

  it('stays finite for a large timestep and for a zero-force step', () => {
    const jumped = stepSpring({ value: 0, velocity: 0 }, 5, 400, 40, 10);
    expect(Number.isFinite(jumped.value)).toBe(true);
    expect(Number.isFinite(jumped.velocity)).toBe(true);
    expect(Math.abs(jumped.value)).toBeLessThan(50);

    const held = stepSpring({ value: 3, velocity: 0 }, 9, 0, 0, 0.5);
    expect(held).toEqual({ value: 3, velocity: 0 });

    const frozen = stepSpring({ value: 3, velocity: 1 }, 9, 80, 12, 0);
    expect(frozen).toEqual({ value: 3, velocity: 1 });
  });

  it('does not explode when underdamped', () => {
    let state = { value: 0, velocity: 0 };
    for (let i = 0; i < 180; i += 1) {
      state = stepSpring(state, 4, 100, 1, 1 / 60);
    }
    expect(Number.isFinite(state.value)).toBe(true);
    expect(Number.isFinite(state.velocity)).toBe(true);
    expect(Math.abs(state.value)).toBeLessThan(80);
  });
});

describe('sampleQuadraticBezier', () => {
  const p0 = { x: 0, y: 0 };
  const control = { x: 0, y: 10 };
  const p2 = { x: 10, y: 0 };

  it('returns the endpoints and the expected midpoint', () => {
    expect(sampleQuadraticBezier(p0, control, p2, 0)).toEqual({ x: 0, y: 0 });
    expect(sampleQuadraticBezier(p0, control, p2, 1)).toEqual({ x: 10, y: 0 });
    const mid = sampleQuadraticBezier(p0, control, p2, 0.5);
    expect(mid.x).toBeCloseTo(2.5, 8);
    expect(mid.y).toBeCloseTo(5, 8);
  });
});

describe('sampleCatmullRom', () => {
  it('passes through p1 and p2 at t=0 and t=1 and produces a smooth curve', () => {
    const p0 = { x: 0, y: 0 };
    const p1 = { x: 100, y: 40 };
    const p2 = { x: 220, y: 120 };
    const p3 = { x: 340, y: 40 };
    expect(sampleCatmullRom(p0, p1, p2, p3, 0)).toEqual(p1);
    expect(sampleCatmullRom(p0, p1, p2, p3, 1)).toEqual(p2);
    const mid = sampleCatmullRom(p0, p1, p2, p3, 0.5);
    expect(mid.x).toBeGreaterThan(100);
    expect(mid.x).toBeLessThan(220);
    expect(mid.y).toBeGreaterThan(40);
  });

  it('handles coincident control points without NaN', () => {
    const p = { x: 50, y: 50 };
    const pt = sampleCatmullRom(p, p, { x: 150, y: 90 }, { x: 150, y: 90 }, 0.5);
    expect(Number.isFinite(pt.x)).toBe(true);
    expect(Number.isFinite(pt.y)).toBe(true);
  });
});

describe('sliceTextByProgress', () => {
  it('reveals a prefix and finishes on the original string', () => {
    expect(sliceTextByProgress('abcd', 0)).toBe('');
    expect(sliceTextByProgress('abcd', 0.5)).toBe('ab');
    expect(sliceTextByProgress('abcd', 1)).toBe('abcd');
    expect(sliceTextByProgress('Draft', 0.99)).toBe('Draf');
    expect(sliceTextByProgress('Draft', 1)).toBe('Draft');
  });

  it('clamps progress and keeps emoji whole', () => {
    expect(sliceTextByProgress('abcd', -1)).toBe('');
    expect(sliceTextByProgress('abcd', 3)).toBe('abcd');
    expect(sliceTextByProgress('', 0.4)).toBe('');
    expect(sliceTextByProgress('A😀B', 2 / 3)).toBe('A😀');
    expect(sliceTextByProgress('A😀B', 1)).toBe('A😀B');
  });
});
