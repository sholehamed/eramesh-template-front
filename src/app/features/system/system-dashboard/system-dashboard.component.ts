import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { comparisons, dashboardTrend, type TrendKey, recentDays, userSplit } from './dashboard-charts';
import { Component, DestroyRef, Input, OnChanges, OnInit, SimpleChanges, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { finalize, Subscription, switchMap, throwError } from 'rxjs';
import { DashboardService, SuperDashboardDto } from './dashboard.service';
import { CountWidgetComponent } from '../../../shared/components/count-widget/count-widget.component';
import { GridColumn, GridComponent, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { SystemUiAccessService, hasSystemUiAccess } from '../../../shared/services/system-ui-access.service';

@Component({
  selector: 'app-system-dashboard.component',
  imports: [SkeletonComponent, CountWidgetComponent, PageHeaderComponent, GridComponent, RouterLink, MatButtonModule, MatCardModule],
  templateUrl: './system-dashboard.component.html',
  styleUrl: './system-dashboard.component.scss',
})
export class SystemDashboardComponent implements OnInit, OnChanges {
  @Input() access?: string;
  private initialized = false;
  private readonly service = inject(DashboardService);
  private readonly uiAccess = inject(SystemUiAccessService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  readonly dashboard = signal<SuperDashboardDto | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly canOpenTenants = signal(false);
  readonly columns: GridColumn[] = [
    { key: 'name', label: 'نام', type: 'text' },
    { key: 'slug', label: 'نام مستعار', type: 'text' },
    { key: 'status', label: 'وضعیت', type: 'text' },
  ];
  readonly trendKey = signal<TrendKey>('tenantRegistrations');
  readonly dailyDetail = signal(false);
  readonly periods = [7, 30, 90] as const;
  readonly period = signal<7 | 30 | 90>(7);
  readonly charts = computed(() => {
    const data = this.dashboard();
    if (!data) return null;
    const trend = dashboardTrend(data, this.trendKey(), this.period(), this.dailyDetail());
    return {
      trend,
      users: userSplit(data.systemUsers, data.tenantUsers),
      days: trend?.days ?? recentDays(data.recentTenants ?? []),
      access: comparisons([
        {label: 'نقش‌ها', count: data.totalRoles},
        {label: 'گروه‌ها', count: data.totalGroups},
        {label: 'مجوزها', count: data.totalPermissions},
      ]),
    };
  });

  readonly recent = computed<PagedList | null>(() => {
    const values = this.dashboard()?.recentTenants;
    if (!Array.isArray(values)) return null;
    const data = values.map(x => ({ ...x, status: x.isActive ? 'فعال' : 'غیرفعال' }));
    return { data, pageNumber: 1, totalPages: 1, totalCount: data.length };
  });
  ngOnInit(): void { this.initialized = true; this.loadDashboard(); }
  ngOnChanges(changes: SimpleChanges): void {
    if (this.initialized && changes['access']) this.loadDashboard();
  }
  loadDashboard(): void {
    this.request?.unsubscribe();
    this.dashboard.set(null);
    this.error.set('');
    this.canOpenTenants.set(false);
    // This route is the shared permission-denied destination. Do not apply a
    // redirecting guard to itself or fetch privileged data on denied navigation.
    if (this.access === 'forbidden') return;
    this.loading.set(true);
    this.request = this.uiAccess.snapshot().pipe(
      switchMap(snapshot => {
        if (!hasSystemUiAccess(snapshot, 'system.dashboard')) return throwError(() => ({ status: 403 }));
        this.canOpenTenants.set(hasSystemUiAccess(snapshot, 'system.tenants'));
        return this.service.getSuperDashboard();
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: value => this.dashboard.set(value),
      error: err => this.error.set(err.status === 401 || err.status === 403 ?
        'دسترسی به داشبورد تأیید نشد.' : 'دریافت اطلاعات داشبورد ناموفق بود.'),
    });
  }
}
