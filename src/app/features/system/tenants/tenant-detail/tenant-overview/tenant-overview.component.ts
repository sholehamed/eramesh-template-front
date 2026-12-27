import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { catchError, combineLatest, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { TenantsService } from '../../tenants.service';

interface TenantOverview { id: string; name: string; slug: string; domain?: string; isActive: boolean; isMaster: boolean; }

@Component({
  selector: 'app-tenant-overview.component',
  imports: [MatCardModule, MatButtonModule, RouterLink],
  template: `
    @if (loading()) { <p role="status">در حال دریافت اطلاعات مستأجر...</p> }
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (tenant(); as item) {
      <mat-card class="mb-25 border-radius">
        <mat-card-content>
          <p>نام: {{ item.name }}</p>
          <p>نام مستعار: {{ item.slug }}</p>
          <p>دامنه: {{ item.domain || 'تعریف نشده' }}</p>
          <p>وضعیت: {{ item.isActive ? 'فعال' : 'غیرفعال' }}</p>
          @if (item.isMaster) { <p>مستأجر نصب؛ مدیریت فقط از طریق تنظیمات نصب.</p> }
        </mat-card-content>
      </mat-card>
    }
    <button mat-button routerLink="/system/tenants" type="button">بازگشت</button>
  `,
  styleUrl: './tenant-overview.component.scss',
})
export class TenantOverviewComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(TenantsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly tenant = signal<TenantOverview | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  ngOnInit(): void {
    combineLatest(this.route.pathFromRoot.map(r => r.paramMap)).pipe(
      map(params => params.map(p => p.get('tenantId')).find(id => !!id)),
      distinctUntilChanged(),
      switchMap(id => {
        this.tenant.set(null);
        this.error.set('');
        this.loading.set(true);
        return id ? this.service.getById(id).pipe(catchError(() => of(null))) : of(null);
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(item => {
      this.loading.set(false);
      if (!item) { this.error.set('دریافت اطلاعات مستأجر ناموفق بود.'); return; }
      this.tenant.set(item as TenantOverview);
    });
  }
}
