import { describe, it, expect } from 'vitest';
import { computeTime } from '../../src/simulation/engine';

// Tests the REAL engine time logic (exported pure function), not a copy.
// 1 tick = 1 in-game hour. 24 ticks/day, 90 days/season, 4 seasons (360 days)/year.
describe('Time Advancement Logic (engine computeTime)', () => {
  it('starts at day 1, season 0, year 1', () => {
    const result = computeTime(1);
    expect(result.hour).toBe(1);
    expect(result.day).toBe(1);
    expect(result.season).toBe(0);
    expect(result.year).toBe(1);
  });

  it('wraps hour from 23 to 0 and advances day', () => {
    const r23 = computeTime(23);
    expect(r23.hour).toBe(23);
    expect(r23.day).toBe(1);

    const r24 = computeTime(24);
    expect(r24.hour).toBe(0);
    expect(r24.day).toBe(2);
  });

  it('advances through multiple days correctly', () => {
    const r48 = computeTime(48);
    expect(r48.day).toBe(3);
    expect(r48.hour).toBe(0);
  });

  it('advances season after 90 days', () => {
    // End of day 90 (tick 2159): still season 0, day 90
    const r2159 = computeTime(2159);
    expect(r2159.season).toBe(0);
    expect(r2159.day).toBe(90);

    // Start of day 91 (tick 2160): season 1, day 1
    const r2160 = computeTime(2160);
    expect(r2160.season).toBe(1);
    expect(r2160.day).toBe(1);
  });

  it('advances year after 360 days', () => {
    const r8639 = computeTime(8639);
    expect(r8639.year).toBe(1);

    const r8640 = computeTime(8640);
    expect(r8640.year).toBe(2);
    expect(r8640.season).toBe(0);
    expect(r8640.day).toBe(1);
  });

  it('cycles through all 4 seasons correctly', () => {
    for (let s = 0; s < 4; s++) {
      const tick = s * 90 * 24; // start of day 1 of each season
      const result = computeTime(tick);
      expect(result.season).toBe(s);
      expect(result.day).toBe(1);
    }
  });
});