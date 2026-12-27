import { Component, DestroyRef, inject, Input, OnChanges, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, finalize, Subscription, switchMap } from 'rxjs';
import { ConfirmDialogComponent, GridCellTemplateDirective, GridColumn, GridComponent,
  GridQuery, PageHeaderComponent, PagedList } from '../../../../shared/components/grid-components';
import { AdminsService, GrantRow } from '../admins.service';

@Component({
  selector: 'app-admin-grants',
  imports: [RouterLink, MatButtonModule, MatDialogModule, GridComponent, GridCellTemplateDirective, PageHeaderComponent],
  templateUrl: './admin-grants.component.html',
})
export class AdminGrantsComponent implements OnChanges {
  @Input() userId?: string;
  @Input() kind: 'roles' | 'permissions' = 'roles';
  private readonly service = inject(AdminsService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readRequest?: Subscription;
  private writeRequest?: Subscription;
  private lastQuery: GridQuery = { pageNumber: 1, pageSize: 10, filters: [] };
  readonly list = signal<PagedList | null>(null);
  readonly error = signal('');
  readonly notice = signal('');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly needsReload = signal(false);
  readonly rolesColumns: GridColumn[] = [
    { key: 'name', label: 'نام نقش', type: 'text' },
    { key: 'isActive', label: 'وضعیت نقش', type: 'text' },
    { key: 'isAssigned', label: 'تخصیص مستقیم', type: 'text' },
  ];
  readonly permissionsColumns: GridColumn[] = [
    { key: 'name', label: 'عنوان مجوز', type: 'text' },
    { key: 'code', label: 'کد مجوز', type: 'text' },
    { key: 'isActive', label: 'وضعیت مجوز', type: 'text' },
    { key: 'isGranted', label: 'مجوز مستقیم', type: 'text' },
  ];

  ngOnChanges(): void {
    this.readRequest?.unsubscribe();
    this.writeRequest?.unsubscribe();
    this.loading.set(false);
    this.busy.set(false);
    this.list.set(null);
    this.error.set('');
    this.notice.set('');
    this.needsReload.set(false);
    // Initial request is emitted by the shared Grid; re-used routes reload.
    if (this.readRequest && this.userId) this.load(this.lastQuery);
  }

  load(query: GridQuery): void {
    this.lastQuery = query;
    if (this.busy() || !this.userId) return;
    this.readRequest?.unsubscribe();
    const id = this.userId;
    const kind = this.kind;
    this.loading.set(true);
    this.error.set('');
    this.readRequest = this.service.grantPage(id, kind, query).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        if (this.userId === id && this.kind === kind) this.loading.set(false);
      })).subscribe({
        next: result => {
          if (this.userId !== id || this.kind !== kind) return;
          if (!Array.isArray(result?.data)) {
            this.list.set(null);
            this.needsReload.set(true);
            this.error.set('پاسخ فهرست معتبر نیست.');
            return;
          }
          this.list.set(result);
          this.needsReload.set(false);
        },
        error: err => {
          if (this.userId !== id || this.kind !== kind) return;
          this.list.set(null);
          this.needsReload.set(true);
          this.error.set(err.status === 401 || err.status === 403 ?
            'دسترسی به تخصیص‌های این حساب مجاز نیست.' : 'دریافت وضعیت تخصیص ناموفق بود.');
        },
      });
  }
  reload(): void { this.load(this.lastQuery); }

  canChange(row: GrantRow, desired: boolean | null): boolean {
    if (!row?.id || !this.userId || this.loading() || this.busy() || this.needsReload() ||
        !this.list()?.data.some(x => x.id === row.id)) return false;
    if (this.kind === 'roles' && 'isAssigned' in row) {
      return desired === true ? !row.isAssigned && row.canAssign === true :
        desired === false && row.isAssigned === true;
    }
    if (this.kind === 'permissions' && 'isGranted' in row) {
      if (desired === null) return typeof row.isGranted === 'boolean';
      return row.canAssign === true && row.isGranted !== desired;
    }
    return false;
  }

  change(row: GrantRow, desired: boolean | null): void {
    if (!this.canChange(row, desired) || !this.userId) return;
    const id = this.userId;
    const kind = this.kind;
    let refresh = false;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    const label = kind === 'roles' ? (desired ? 'تخصیص نقش' : 'حذف نقش') :
      (desired === null ? 'حذف مجوز مستقیم' : desired ? 'اجازه مستقیم' : 'رد مستقیم');
    this.writeRequest = this.dialog.open(ConfirmDialogComponent, {
      width: '400px', data: { title: label, message: label + ' برای «' + row.name + '» تأیید شود؟',
        acceptLabel: 'تأیید', cancelLabel: 'انصراف' },
    }).afterClosed().pipe(switchMap(confirmed => {
      if (confirmed !== true || this.userId !== id || this.kind !== kind) return EMPTY;
      return kind === 'roles' ? this.service.setRole(id, row.id, desired === true) :
        this.service.setPermission(id, row.id, desired);
    }), takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (this.userId !== id || this.kind !== kind) return;
      this.busy.set(false);
      if (refresh) this.reload();
    })).subscribe({
      next: () => { refresh = true; this.notice.set('عملیات انجام شد؛ وضعیت از سرور بازخوانی می‌شود.'); },
      error: err => {
        this.needsReload.set(true);
        this.list.set(null);
        this.error.set(err.status === 401 || err.status === 403 ?
          'این تغییر مجاز نیست.' : 'نتیجه عملیات تأیید نشد. ابتدا وضعیت را دوباره بارگذاری کنید.');
      },
    });
  }
}
