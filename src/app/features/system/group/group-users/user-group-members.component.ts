import { Component, DestroyRef, inject, Input, OnChanges, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, finalize, Observable, Subscription, switchMap } from 'rxjs';
import { ConfirmDialogComponent, GridCellTemplateDirective, GridColumn, GridComponent,
  GridQuery, PageHeaderComponent, PagedList } from '../../../../shared/components/grid-components';
import { GroupsService, GroupAssignmentRow } from '../groups.service';

@Component({
  selector: 'app-user-group-members',
  imports: [RouterLink, MatButtonModule, MatDialogModule, GridComponent, GridCellTemplateDirective, PageHeaderComponent],
  templateUrl: './user-group-members.component.html',
})
export class UserGroupMembersComponent implements OnChanges {
  @Input({ required: true }) groupId!: string;
  @Input() kind: 'members' | 'roles' = 'members';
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
  readonly memberColumns: GridColumn[] = [
    { key: 'userName', label: 'نام کاربری', type: 'text' },
    { key: 'firstName', label: 'نام', type: 'text' },
    { key: 'lastName', label: 'نام خانوادگی', type: 'text' },
    { key: 'isActive', label: 'وضعیت حساب', type: 'text' },
    { key: 'isMember', label: 'عضویت', type: 'text' },
  ];

  readonly roleColumns: GridColumn[] = [
    { key: 'name', label: 'نام نقش', type: 'text' },
    { key: 'isActive', label: 'وضعیت نقش', type: 'text' },
    { key: 'isAssigned', label: 'تخصیص نقش', type: 'text' },
  ];
  get columns(): GridColumn[] { return this.kind === 'roles' ? this.roleColumns : this.memberColumns; }
  isAssigned(row: GroupAssignmentRow): boolean {
    return 'isAssigned' in row ? row.isAssigned : row.isMember;
  }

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
    const kind = this.kind;
    this.loading.set(true);
    this.error.set('');
    const request: Observable<PagedList> = kind === 'roles' ? this.service.roleCatalog(id, query) : this.service.memberCatalog(id, query);
    this.readRequest = request.pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        if (this.groupId === id && this.kind === kind) this.loading.set(false);
      })).subscribe({
        next: result => {
          if (this.groupId !== id || this.kind !== kind) return;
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
          if (this.groupId !== id || this.kind !== kind) return;
          this.list.set(null);
          this.needsReload.set(true);
          this.error.set(err.status === 401 || err.status === 403 ?
            'دسترسی به تخصیص‌های این گروه مجاز نیست.' : 'دریافت وضعیت تخصیص ناموفق بود.');
        },
      });
  }
  reload(): void { this.load(this.lastQuery); }

  canChange(row: GroupAssignmentRow, desired: boolean): boolean {
    if (!row?.id || (this.kind === 'roles') !== ('isAssigned' in row) || !this.groupId || this.loading() || this.busy() || this.needsReload()) return false;
    const current = this.list()?.data.find(x => x.id === row.id) as GroupAssignmentRow | undefined;
    if (!current || (this.kind === 'roles') !== ('isAssigned' in current) || this.isAssigned(current) === desired) return false;
    return desired ? current.canAssign === true : current.canRemove === true;
  }

  change(row: GroupAssignmentRow, desired: boolean): void {
    if (!this.canChange(row, desired) || !this.groupId) return;
    const id = this.groupId;
    const kind = this.kind;
    let refresh = false;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    const label = kind === 'roles' ? (desired ? 'تخصیص نقش' : 'حذف نقش') : (desired ? 'افزودن عضو' : 'حذف عضو');
    this.writeRequest = this.dialog.open(ConfirmDialogComponent, {
      width: '400px', data: { title: label, message: label + ' برای «' + ('name' in row ? row.name : row.userName) + '» تأیید شود؟',
        acceptLabel: 'تأیید', cancelLabel: 'انصراف' },
    }).afterClosed().pipe(switchMap(confirmed => {
      if (confirmed !== true || this.groupId !== id || this.kind !== kind) return EMPTY;
      return kind === 'roles' ? this.service.setRole(id, row.id, desired) : this.service.setMember(id, row.id, desired);
    }), takeUntilDestroyed(this.destroyRef), finalize(() => {
      if (this.groupId !== id || this.kind !== kind) return;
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
