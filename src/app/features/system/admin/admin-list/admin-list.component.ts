import { Component, DestroyRef, inject, Input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, finalize, filter, switchMap, Subscription, timer } from 'rxjs';
import { ConfirmDialogComponent, GridCellTemplateDirective, GridColumn, GridComponent, GridHeaderFilterTemplateDirective,
  GridQuery, PageHeaderComponent, PagedList, TextFilterComponent } from '../../../../shared/components/grid-components';
import { SystemUiAccessService } from '../../../../shared/services/system-ui-access.service';
import { TokenStorageService } from '../../../../shared/services/token-storage.service';
import { AdminRow, AdminsService, InitialPassword } from '../admins.service';

@Component({
  selector: 'app-admin-list',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatDialogModule, GridComponent, PageHeaderComponent,
    GridHeaderFilterTemplateDirective, GridCellTemplateDirective, TextFilterComponent],
  templateUrl: './admin-list.component.html',
})
export class AdminListComponent implements OnInit {
  @Input() access?: string;
  private readonly uiAccess = inject(SystemUiAccessService);
  readonly grantPages = signal<Set<string>>(new Set());
  ngOnInit(): void {
    this.uiAccess.snapshot().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: snapshot => this.grantPages.set(new Set((Array.isArray(snapshot?.entries) ? snapshot.entries : []).filter(e => e.allowed === true).map(e => e.key))),
      error: () => this.grantPages.set(new Set()),
    });
  }
  canManageGrant(row: AdminRow, kind: 'roles' | 'permissions'): boolean {
    const action = kind === 'roles' ? 'assign-role' : 'assign-permission';
    return this.canEdit(row) && this.grantPages().has('system.admins.' + kind) &&
      this.grantPages().has('system.admins.action.' + action);
  }
  private readonly service = inject(AdminsService);
  private readonly storage = inject(TokenStorageService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  readonly list = signal<PagedList | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly issueError = signal('');
  readonly issuing = signal(false);
  readonly reveal = signal<(InitialPassword & { userName: string; expiryLabel: string }) | null>(null);
  private listRequest?: Subscription;
  private expiry?: Subscription;
  readonly columns: GridColumn[] = [
    { key: 'userName', label: 'نام کاربری', type: 'text', sortable: true },
    { key: 'firstName', label: 'نام', type: 'text', sortable: true },
    { key: 'lastName', label: 'نام خانوادگی', type: 'text', sortable: true },
    { key: 'email', label: 'ایمیل', type: 'text' },
    { key: 'isActive', label: 'وضعیت', type: 'text' },
    { key: 'isLockedOut', label: 'قفل حساب', type: 'text' },
  ];

  constructor() {
    this.destroyRef.onDestroy(() => this.dismissSecret());
  }

  load(query: GridQuery): void {
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.listRequest = this.service.pagedList(query).pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false))).subscribe({
        next: result => this.list.set({ ...result, data: result.data ?? [] }),
        error: err => {
          this.list.set(null);
          this.error.set(err.status === 401 || err.status === 403 ?
            'دسترسی به مدیران سیستم مجاز نیست.' : 'دریافت فهرست مدیران ناموفق بود.');
        },
      });
  }

  canEdit(row: AdminRow): boolean {
    return !!row.id && row.id !== this.storage.getUserSub();
  }

  canIssue(row: AdminRow): boolean {
    // This is advisory only. Inactive suspended/granted accounts are rejected
    // by the server, not inferred from grid fields.
    return this.canEdit(row) && row.isActive === false;
  }

  issue(row: AdminRow): void {
    if (this.issuing() || this.reveal() || !this.canIssue(row)) return;
    this.issueError.set('');
    this.issuing.set(true);
    this.dialog.open(ConfirmDialogComponent, {
      width: '400px', data: {
        title: 'صدور رمز موقت',
        message: 'رمز موقت فقط یک‌بار نمایش داده می‌شود. در صورت صدور مجدد، رمز و درخواست قبلی باطل می‌شوند.',
        acceptLabel: 'صدور رمز', cancelLabel: 'انصراف',
      },
    }).afterClosed().pipe(filter(confirmed => confirmed === true),
      switchMap(() => this.canIssue(row) ? this.service.issueInitialPassword(row.id) : EMPTY),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.issuing.set(false))).subscribe({
        next: result => {
          const expires = Date.parse(result?.expiresAtUtc ?? '');
          if (!/^(?:[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]{6}-){3}[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]{6}$/.test(result?.temporaryPassword ?? '') ||
              !Number.isFinite(expires) || expires <= Date.now()) {
            this.issueError.set('پاسخ صدور رمز معتبر نیست. صدور خودکار مجدد انجام نشد.');
            return;
          }
          this.reveal.set({ ...result, userName: row.userName,
            expiryLabel: new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short' }).format(expires) });
          this.expiry = timer(expires - Date.now()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.dismissSecret());
        },
        error: err => this.issueError.set(err.status === 401 || err.status === 403 ?
          'صدور رمز برای این حساب مجاز یا فعال نیست.' :
          err.status === 429 ? 'تعداد درخواست‌ها بیش از حد مجاز است.' :
          'صدور رمز تأیید نشد. هیچ تلاش خودکاری انجام نمی‌شود.'),
      });
  }

  dismissSecret(): void {
    this.expiry?.unsubscribe();
    this.expiry = undefined;
    this.reveal.set(null);
  }
}
