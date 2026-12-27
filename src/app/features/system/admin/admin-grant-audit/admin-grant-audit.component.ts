import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { finalize, Subscription } from 'rxjs';
import { GridCellTemplateDirective, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../../shared/components/grid-components';
import { AdminsService } from '../admins.service';

@Component({
  selector: 'app-admin-grant-audit',
  imports: [RouterLink, MatButtonModule, GridComponent, GridCellTemplateDirective, PageHeaderComponent],
  templateUrl: './admin-grant-audit.component.html',
})
export class AdminGrantAuditComponent {
  private readonly service = inject(AdminsService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private lastQuery: GridQuery = { pageNumber: 1, pageSize: 10, filters: [] };
  readonly list = signal<PagedList | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly columns: GridColumn[] = [
    { key: 'occurredAtUtc', label: 'زمان (UTC)', type: 'text' },
    { key: 'kind', label: 'نوع تخصیص', type: 'text' },
    { key: 'action', label: 'عملیات', type: 'text' },
    { key: 'actorUserId', label: 'شناسه عامل', type: 'text' },
    { key: 'targetId', label: 'شناسه هدف', type: 'text' },
    { key: 'relatedId', label: 'شناسه مرتبط', type: 'text' },
    { key: 'previousGrant', label: 'قبل', type: 'text' },
    { key: 'currentGrant', label: 'بعد', type: 'text' },
    { key: 'id', label: 'شناسه رویداد', type: 'text' },
  ];
  private readonly kinds: Record<string, string> = {
    UserRole: 'نقش مستقیم کاربر', UserPermission: 'مجوز مستقیم کاربر',
    UserGroup: 'عضویت گروه', GroupRole: 'نقش گروه', RolePermission: 'مجوز نقش',
  };
  private readonly actions: Record<string, string> = {
    grant: 'تخصیص', revoke: 'لغو', allow: 'اجازه', deny: 'رد', clear: 'پاک کردن تخصیص مستقیم',
  };
  kindLabel(value: string): string { return this.kinds[value] ?? value; }
  actionLabel(value: string): string { return this.actions[value] ?? value; }
  grantLabel(value: boolean | null, kind: string): string {
    if (kind === 'UserPermission') return value === true ? 'مجاز' : value === false ? 'رد' : 'ارث‌بری';
    return value === true ? 'تخصیص یافته' : value === false ? 'بدون تخصیص' : 'بدون مقدار مستقیم';
  }
  dateLabel(value: string): string {
    const time = Date.parse(value);
    return Number.isFinite(time) ? new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC',
    }).format(time) : '—';
  }
  load(query: GridQuery): void {
    this.lastQuery = query;
    this.request?.unsubscribe();
    this.list.set(null);
    this.error.set('');
    this.loading.set(true);
    this.request = this.service.grantAudit(query).pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false))).subscribe({
        next: result => {
          if (!Array.isArray(result?.data)) { this.error.set('پاسخ سوابق معتبر نیست.'); return; }
          this.list.set(result);
        },
        error: err => this.error.set(err.status === 401 || err.status === 403 ?
          'دسترسی به سوابق تغییر دسترسی مجاز نیست.' : 'دریافت سوابق ناموفق بود.'),
      });
  }
  reload(): void { this.load(this.lastQuery); }
}
