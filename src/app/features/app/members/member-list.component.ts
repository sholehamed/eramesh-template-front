import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, filter, finalize, switchMap, Subscription, timer } from 'rxjs';
import { ConfirmDialogComponent, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { MemberCapabilities, MemberRow, MembersService, memberLifecycleLabel } from './members.service';
import { MemberSecret, toMemberSecret } from './member-secret';
import { MemberSecretComponent } from './member-secret.component';

@Component({
  selector: 'app-workspace-member-list',
  imports: [GridComponent, PageHeaderComponent, RouterLink, MatButtonModule, MatDialogModule, MemberSecretComponent],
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
  readonly secret = signal<MemberSecret | null>(null);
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
        this.list.set({ data: data.items.map(row => ({ ...row, status: memberLifecycleLabel(row) })),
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
  changeState(row: MemberRow): void {
    if (this.busy() || this.secret() || !this.service.canChangeState(row, this.caps())) return;
    this.busy.set(true);
    this.operationError.set('');
    this.notice.set('');
    const page = this.list()?.pageNumber ?? 1;
    let attempted = false;
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: row.isActive ? 'غیرفعال‌سازی عضو' : 'فعال‌سازی مجدد عضو',
      message: row.isActive ? 'دسترسی عضو قطع می‌شود و نشست‌ها و اعتبارنامه‌های موقت او باطل خواهند شد.' :
        'عضو با رمز دائمی خود دوباره می‌تواند وارد شود. نشست‌های قبلی معتبر نمی‌شوند.',
      acceptLabel: row.isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(filter(ok => ok === true),
      switchMap(() => {
        if (!this.service.canChangeState(row, this.caps())) return EMPTY;
        attempted = true;
        return this.service.changeState(row);
      }),
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.busy.set(false);
        if (attempted && this.list()) this.loadPage(page);
      })).subscribe({
      next: result => this.notice.set(result.isActive ? 'عضو فعال شد.' : 'عضو غیرفعال شد.'),
      error: err => this.operationError.set(this.failure(err.status)),
    });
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
        const secret = toMemberSecret(result, row.userName);
        if (!secret) {
          this.operationError.set('پاسخ رمز موقت معتبر نیست؛ صدور خودکار مجدد انجام نشد.');
          return;
        }
        this.secret.set(secret);
        this.expiry = timer(Math.max(0, Date.parse(secret.expiresAtUtc) - Date.now()))
          .pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.dismissSecret());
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
