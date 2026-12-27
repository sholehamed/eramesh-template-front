import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, filter, finalize, switchMap, Subscription, timer } from 'rxjs';
import { ConfirmDialogComponent, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { InitialPassword, MemberCapabilities, MemberRow, MembersService } from './members.service';

@Component({
  selector: 'app-workspace-member-list',
  imports: [GridComponent, PageHeaderComponent, RouterLink, MatButtonModule, MatCardModule, MatDialogModule],
  templateUrl: './member-list.component.html',
})
export class MemberListComponent implements OnInit {
  readonly service = inject(MembersService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private expiry?: Subscription;
  readonly caps = signal<MemberCapabilities | null>(null);
  readonly list = signal<PagedList | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly operationError = signal('');
  readonly notice = signal('');
  readonly secret = signal<(InitialPassword & { userName: string; expiryLabel: string }) | null>(null);
  readonly columns: GridColumn[] = [
    { key: 'userName', label: 'نام کاربری', type: 'text' },
    { key: 'firstName', label: 'نام', type: 'text' },
    { key: 'lastName', label: 'نام خانوادگی', type: 'text' },
    { key: 'email', label: 'ایمیل', type: 'text' },
    { key: 'status', label: 'وضعیت', type: 'text' },
  ];
  constructor() { this.destroyRef.onDestroy(() => this.dismissSecret()); }
  ngOnInit(): void {
    this.service.capabilities().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: caps => this.caps.set(caps), error: () => this.caps.set(null),
    });
    this.loadPage(1);
  }
  load(query: GridQuery): void { this.loadPage(query.pageNumber); }
  loadPage(page: number): void {
    if (this.busy() || this.secret()) return;
    this.request?.unsubscribe();
    this.error.set('');
    this.loading.set(true);
    this.request = this.service.list(page).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: data => {
        if (!data || !Array.isArray(data.items) || data.page !== page || data.items.length > 20 ||
            typeof data.hasNext !== 'boolean' || !Number.isInteger(data.totalCount) || data.totalCount < 0) {
          this.list.set(null);
          this.error.set('پاسخ فهرست معتبر نیست.');
          return;
        }
        // The API contract is fixed at 20 rows; do not pretend it supports arbitrary filters.
        const count = Math.min(data.totalCount, 20000);
        this.list.set({ data: data.items.map(row => ({ ...row, status: row.isActive ? 'فعال' : 'غیرفعال' })),
          pageNumber: page, totalPages: Math.max(1, Math.ceil(count / 20)), totalCount: count });
      },
      error: err => {
        this.list.set(null);
        this.error.set(err.status === 401 || err.status === 403 ? 'دسترسی به اعضا تأیید نشد.' : 'دریافت اعضا ناموفق بود.');
      },
    });
  }
  canInvite(row: MemberRow): boolean {
    return this.service.canTarget(row) && !!row.email?.trim() && this.service.allows('INVITE', this.caps());
  }
  canIssue(row: MemberRow): boolean {
    return this.service.canTarget(row) && this.service.allows('ISSUE-TEMP-PASSWORD', this.caps());
  }
  invite(row: MemberRow): void {
    if (this.busy() || this.secret() || !this.canInvite(row)) return;
    this.busy.set(true);
    this.operationError.set('');
    this.notice.set('');
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'ارسال دعوت‌نامه', message: 'دعوت‌نامه به ایمیل ثبت‌شده عضو ارسال می‌شود. دعوت یا رمز موقت قبلی ممکن است باطل شود.',
      acceptLabel: 'ارسال', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(filter(ok => ok === true),
      switchMap(() => this.canInvite(row) ? this.service.invite(row.id) : EMPTY),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: receipt => this.notice.set(receipt?.status === 'submitted' ?
        'دعوت‌نامه به سرویس ایمیل تحویل شد؛ دریافت در صندوق ورودی تأیید نشده است.' :
        'نتیجه ارسال تأیید نشد؛ قبل از ارسال مجدد وضعیت را بررسی کنید.'),
      error: err => this.operationError.set(this.failure(err.status)),
    });
  }
  issue(row: MemberRow): void {
    if (this.busy() || this.secret() || !this.canIssue(row)) return;
    this.busy.set(true);
    this.operationError.set('');
    this.notice.set('');
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'صدور رمز موقت', message: 'رمز فقط یک‌بار نمایش داده می‌شود و صدور مجدد، رمز و دعوت قبلی را باطل می‌کند.',
      acceptLabel: 'صدور رمز', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(filter(ok => ok === true),
      switchMap(() => this.canIssue(row) ? this.service.issue(row.id) : EMPTY),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: result => {
        const expires = Date.parse(result?.expiresAtUtc ?? '');
        if (!/^(?:[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]{6}-){3}[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]{6}$/.test(result?.temporaryPassword ?? '') ||
            result.temporaryPassword.length !== 27 || !Number.isFinite(expires) || expires <= Date.now() ||
            expires - Date.now() > 61 * 60 * 1000) {
          this.operationError.set('پاسخ رمز موقت معتبر نیست؛ صدور خودکار مجدد انجام نشد.');
          return;
        }
        this.secret.set({ temporaryPassword: result.temporaryPassword, expiresAtUtc: result.expiresAtUtc,
          userName: row.userName, expiryLabel: new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' }).format(expires) });
        this.expiry = timer(expires - Date.now()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.dismissSecret());
      },
      error: err => this.operationError.set(this.failure(err.status)),
    });
  }
  dismissSecret(): void {
    this.expiry?.unsubscribe();
    this.expiry = undefined;
    this.secret.set(null);
  }
  private failure(status: number): string {
    if (status === 401 || status === 403) {
      this.list.set(null);
      this.caps.set(null);
      this.dismissSecret();
      this.error.set('دسترسی را دوباره بررسی کنید.');
    }
    return status === 401 || status === 403 ? 'مجوز عملیات تأیید نشد.' :
      status === 404 ? 'عضو شرایط لازم را ندارد یا قابلیت فعال نیست.' :
      status === 429 ? 'تعداد درخواست‌ها بیش از حد مجاز است.' :
      status === 503 ? 'سرویس ارسال یا فعال‌سازی در دسترس نیست.' :
      status === 409 ? 'تعارض رخ داده است؛ وضعیت عضو را دوباره بررسی کنید.' :
      'نتیجه عملیات تأیید نشد؛ تلاش مجدد خودکار انجام نشد.';
  }
}
