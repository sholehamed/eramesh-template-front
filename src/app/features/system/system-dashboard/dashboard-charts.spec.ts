import { describe, expect, it } from 'vitest';
import { comparisons, dashboardTrend, registrationWindow, recentDays, userSplit } from './dashboard-charts';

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

it('slices the latest days including zeros and recalculates totals and scale', () => {
  const rows = Array.from({length: 90}, (_, i) => ({
    day: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
    count: i === 0 ? 10 : i === 60 ? 4 : i === 89 ? 2 : 0
  }));
  const week = registrationWindow(rows, 7);
  expect(week.days).toHaveLength(7);
  expect(week.total).toBe(2);
  expect(week.days[0].width).toBe(0);
  expect(week.days[6].width).toBe(100);
  expect(registrationWindow(rows, 30).total).toBe(6);
  expect(registrationWindow(rows, 90).total).toBe(16);
});

it('switches series independently and hides unavailable metrics during rollout', () => {
  const rows = (count: number) => Array.from({length: 90}, (_, i) => ({
    day: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10), count
  }));
  const data = { tenantRegistrations: rows(1), userRegistrations: rows(2), settledOrdersByDay: rows(3) };
  expect(dashboardTrend(data, 'userRegistrations', 7)?.total).toBe(14);
  expect(dashboardTrend(data, 'settledOrdersByDay', 30)?.total).toBe(90);
  const legacy = { tenantRegistrations: rows(1), userRegistrations: [] };
  expect(dashboardTrend(legacy, 'userRegistrations', 90)?.selected.key).toBe('tenantRegistrations');
  expect(dashboardTrend({}, 'settledOrdersByDay', 7)).toBeNull();
});
