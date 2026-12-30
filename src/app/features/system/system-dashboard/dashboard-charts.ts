import type { SuperDashboardDto } from './dashboard.service';

export function comparisons(rows: {label: string; count: number}[]) {
  const max = Math.max(1, ...rows.map(row => row.count));
  return rows.map(row => ({ ...row, width: 100 * row.count / max }));
}

export function userSplit(system: number, tenant: number) {
  return system + tenant > 0 ? 100 * system / (system + tenant) : null;
}

// Only the records in the recent list are available, not a complete time series.
export function recentDays(rows: Pick<SuperDashboardDto['recentTenants'][number], 'createdAt'>[]) {
  const times: number[] = [];
  const format = new Intl.DateTimeFormat('fa-IR', {
    timeZone: 'Asia/Tehran', day: 'numeric', month: 'short', year: 'numeric'
  });
  for (const { createdAt } of rows) {
    if (!createdAt) continue;
    const time = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/i.test(createdAt) ? createdAt : createdAt + 'Z');
    if (!Number.isFinite(time)) continue;
    times.push(time);
  }
  const days = new Map<string, number>();
  for (const time of times.sort((a, b) => a - b)) {
    const label = format.format(time);
    days.set(label, (days.get(label) ?? 0) + 1);
  }
  return comparisons([...days].map(([label, count]) => ({label, count})));
}

export function registrationWindow(rows: NonNullable<SuperDashboardDto['tenantRegistrations']>, period: 7 | 30 | 90) {
  const format = new Intl.DateTimeFormat('fa-IR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const selected = rows.slice(-period);
  return {
    total: selected.reduce((sum, row) => sum + row.count, 0),
    days: comparisons(selected.map(row => ({
      label: format.format(new Date(row.day + 'T00:00:00Z')), count: row.count
    })))
  };
}

export type TrendKey = 'tenantRegistrations' | 'userRegistrations' | 'settledOrdersByDay';
const series = [
  { key: 'tenantRegistrations', label: 'ثبت‌نام مستأجرها', unit: 'ثبت‌نام' },
  { key: 'userRegistrations', label: 'کاربران جدید', unit: 'حساب ایجادشده' },
  { key: 'settledOrdersByDay', label: 'سفارش‌های تسویه‌شده', unit: 'سفارش تسویه‌شده' },
] as const;

export function dashboardTrend(data: Pick<SuperDashboardDto, TrendKey>, key: TrendKey, period: 7 | 30 | 90, daily = false) {
  const available = series.filter(item => data[item.key]?.length === 90);
  const selected = available.find(item => item.key === key) ?? available[0];
  if (!selected) return null;
  const window = registrationWindow(data[selected.key]!, period);
  const step = daily || period === 7 ? 1 : period / 6;
  if (step === 1) return { available, selected, step, ...window };
  const buckets = [];
  for (let i = 0; i < window.days.length; i += step) {
    const group = window.days.slice(i, i + step);
    buckets.push({
      label: group[0].label + ' تا ' + group[group.length - 1].label,
      count: group.reduce((sum, day) => sum + day.count, 0)
    });
  }
  return { available, selected, step, total: window.total, days: comparisons(buckets) };
}
