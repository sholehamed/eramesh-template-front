import { Component, DestroyRef, Input, OnChanges, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { finalize, Observable, Subscription } from 'rxjs';
import { GridCellTemplateDirective, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../../shared/components/grid-components';
import { AdminsService } from '../admins.service';

@Component({
  selector: 'app-admin-grant-audit',
  imports: [RouterLink, MatButtonModule, GridComponent, GridCellTemplateDirective, PageHeaderComponent],
  templateUrl: './admin-grant-audit.component.html',
})
export class AdminGrantAuditComponent implements OnChanges {
  @Input() kind: 'grant' | 'lifecycle' | 'denial' = 'grant';
  private readonly service = inject(AdminsService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private lastQuery: GridQuery = { pageNumber: 1, pageSize: 10, filters: [] };
  readonly list = signal<PagedList | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly grantColumns: GridColumn[] = [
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
  readonly lifecycleColumns: GridColumn[] = [
    { key: 'occurredAtUtc', label: 'زمان (UTC)', type: 'text' },
    { key: 'action', label: 'عملیات', type: 'text' },
    { key: 'actorUserId', label: 'شناسه عامل', type: 'text' },
    { key: 'targetUserId', label: 'شناسه حساب', type: 'text' },
    { key: 'previousIsActive', label: 'فعال قبل', type: 'text' },
    { key: 'currentIsActive', label: 'فعال بعد', type: 'text' },
    { key: 'previousIsLockedOut', label: 'قفل قبل', type: 'text' },
    { key: 'currentIsLockedOut', label: 'قفل بعد', type: 'text' },
    { key: 'id', label: 'شناسه رویداد', type: 'text' },
  ];
  readonly denialColumns: GridColumn[] = [
    { key: 'occurredAtUtc', label: 'زمان (UTC)', type: 'text' },
    { key: 'httpMethod', label: 'متد HTTP', type: 'text' },
    { key: 'routeTemplate', label: 'الگوی مسیر', type: 'text' },
    { key: 'outcome', label: 'نتیجه', type: 'text' },
    { key: 'actorUserId', label: 'شناسه عامل', type: 'text' },
    { key: 'id', label: 'شناسه رویداد', type: 'text' },
  ];
  get columns(): GridColumn[] {
    return this.kind === 'lifecycle' ? this.lifecycleColumns : this.kind === 'denial' ? this.denialColumns : this.grantColumns;
  }
  ngOnChanges(): void {
    // The grid emits the initial query. Reload only an already-used component.
    if (this.request) this.load(this.lastQuery);
  }
  stateLabel(value: boolean | null): string { return value === true ? 'بله' : value === false ? 'خیر' : '—'; }
  outcomeLabel(value: string): string { return value === 'challenge' ? 'نیاز به احراز هویت (401)' : value === 'forbidden' ? 'دسترسی رد شد (403)' : value; }
  private readonly kinds: Record<string, string> = {
    UserRole: 'نقش مستقیم کاربر', UserPermission: 'مجوز مستقیم کاربر',
    UserGroup: 'عضویت گروه', GroupRole: 'نقش گروه', RolePermission: 'مجوز نقش',
  };
  private readonly actions: Record<string, string> = {
    create_inactive: 'ایجاد غیرفعال', temp_issued: 'صدور رمز موقت', temp_verified: 'تأیید رمز موقت',
    temp_activated: 'فعال‌سازی اولیه', profile_updated: 'ویرایش مشخصات', suspended: 'تعلیق',
    reactivated: 'فعال‌سازی مجدد', locked: 'قفل حساب', unlocked: 'بازکردن قفل',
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
    const request: Observable<PagedList> = this.kind === 'lifecycle' ? this.service.lifecycleAudit(query) :
      this.kind === 'denial' ? this.service.denialAudit(query) : this.service.grantAudit(query);
    this.request = request.pipe(takeUntilDestroyed(this.destroyRef),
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
