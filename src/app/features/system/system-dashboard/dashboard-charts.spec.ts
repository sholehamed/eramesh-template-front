import { describe, expect, it } from 'vitest';
import { comparisons, recentDays, userSplit } from './dashboard-charts';

describe('System dashboard charts', () => {
  it('handles empty and single-category distributions', () => {
    expect(userSplit(0, 0)).toBeNull();
    expect(userSplit(0, 2)).toBe(0);
    expect(userSplit(3, 0)).toBe(100);
    expect(userSplit(1, 3)).toBe(25);
    expect(comparisons([{label:'empty', count:0}])[0].width).toBe(0);
  });
  it('orders and groups only supplied records at Tehran midnight', () => {
    const days = recentDays([
      {createdAt:'2026-12-30T20:31:00Z'},
      {createdAt:'2026-12-30T20:29:00Z'},
      {createdAt:'2026-12-31T00:01:00+03:30'},
      {createdAt:'invalid'},
    ]);
    expect(days.map(d => d.count)).toEqual([1, 2]);
    expect(days.map(d => d.width)).toEqual([50, 100]);
    expect(recentDays([])).toEqual([]);
  });
});
