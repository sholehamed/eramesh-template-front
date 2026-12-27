import { Component, DestroyRef, inject, Input, OnChanges, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, finalize, Subscription, switchMap } from 'rxjs';
import { ConfirmDialogComponent, GridCellTemplateDirective, GridColumn, GridComponent,
  GridQuery, PageHeaderComponent, PagedList } from '../../../../shared/components/grid-components';
import { GroupsService, GroupMemberRow } from '../groups.service';

@Component({
  selector: 'app-user-group-members',
  imports: [RouterLink, MatButtonModule, MatDialogModule, GridComponent, GridCellTemplateDirective, PageHeaderComponent],
  templateUrl: './user-group-members.component.html',
})
export class UserGroupMembersComponent implements OnChanges {
  @Input({ required: true }) groupId!: string;
  private readonly service = inject(GroupsService);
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
  readonly columns: GridColumn[] = [
    { key: 'userName', label: 'نام کاربری', type: 'text' },
    { key: 'firstName', label: 'نام', type: 'text' },
    { key: 'lastName', label: 'نام خانوادگی', type: 'text' },
    { key: 'isActive', label: 'وضعیت حساب', type: 'text' },
    { key: 'isMember', label: 'عضویت', type: 'text' },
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
    if (this.readRequest && this.groupId) this.load(this.lastQuery);
  }

  load(query: GridQuery): void {
    this.lastQuery = query;
    if (this.busy() || !this.groupId) return;
    this.readRequest?.unsubscribe();
    const id = this.groupId;
    this.loading.set(true);
    this.error.set('');
    this.readRequest = this.service.memberCatalog(id, query).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        if (this.groupId === id) this.loading.set(false);
      })).subscribe({
        next: result => {
          if (this.groupId !== id) return;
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
          if (this.groupId !== id) return;
          this.list.set(null);
          this.needsReload.set(true);
          this.error.set(err.status === 401 || err.status === 403 ?
            'دسترسی به عضویت‌های این حساب مجاز نیست.' : 'دریافت وضعیت عضویت ناموفق بود.');
        },
      });
  }
  reload(): void { this.load(this.lastQuery); }

  canChange(row: GroupMemberRow, desired: boolean): boolean {
    if (!row?.id || !this.groupId || this.loading() || this.busy() || this.needsReload()) return false;
    const current = this.list()?.data.find(x => x.id === row.id) as GroupMemberRow | undefined;
    if (!current || current.isMember === desired) return false;
    return desired ? current.canAssign === true : current.canRemove === true;
  }

  change(row: GroupMemberRow, desired: boolean): void {
    if (!this.canChange(row, desired) || !this.groupId) return;
    const id = this.groupId;
    let refresh = false;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    const label = desired ? 'افزودن عضو' : 'حذف عضو';
    this.writeRequest = this.dialog.open(ConfirmDialogComponent, {
      width: '400px', data: { title: label, message: label + ' برای «' + row.userName + '» تأیید شود؟',
        acceptLabel: 'تأیید', cancelLabel: 'انصراف' },
    }).afterClosed().pipe(switchMap(confirmed => {
      if (confirmed !== true || this.groupId !== id) return EMPTY;
      return this.service.setMember(id, row.id, desired);
    }), takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (this.groupId !== id) return;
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
