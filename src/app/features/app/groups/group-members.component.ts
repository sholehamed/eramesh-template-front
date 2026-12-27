import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, Subscription, filter, finalize, forkJoin, switchMap } from 'rxjs';
import { ConfirmDialogComponent, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { GroupCapabilities, GroupMemberItem, GroupMembersPage, GroupsService } from './groups.service';

@Component({
  selector: 'app-workspace-group-members',
  imports: [GridComponent, PageHeaderComponent, MatButtonModule, MatDialogModule, RouterLink],
  templateUrl: './group-members.component.html',
})
export class GroupMembersComponent implements OnInit {
  readonly service = inject(GroupsService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private groupId = '';
  private page = 1;
  readonly data = signal<GroupMembersPage | null>(null);
  readonly caps = signal<GroupCapabilities | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly columns: GridColumn[] = [
    { key: 'userName', label: 'نام کاربری', type: 'text' },
    { key: 'status', label: 'عضویت', type: 'text' },
  ];
  readonly list = computed<PagedList | null>(() => {
    const data = this.data();
    if (!data) return null;
    const count = Math.min(data.totalCount, 20000);
    return { data: data.items.map(item => ({ ...item, status: item.assigned ? 'عضو گروه' : 'غیرعضو' })),
      pageNumber: data.page, totalPages: Math.max(1, Math.ceil(count / 20)), totalCount: count };
  });
  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.groupId = params.get('groupId') ?? '';
      this.page = 1;
      this.data.set(null);
      this.caps.set(null);
      if (!this.busy()) this.loadPage(1);
    });
  }
  load(query: GridQuery): void { if (!this.blocked()) this.loadPage(query.pageNumber); }
  reload(): void { this.loadPage(this.page); }
  private loadPage(page: number): void {
    if (this.busy()) return;
    this.request?.unsubscribe();
    this.page = page;
    this.loading.set(true);
    this.blocked.set(false);
    this.error.set('');
    this.data.set(null);
    this.caps.set(null);
    this.request = forkJoin({ data: this.service.memberPage(this.groupId, page), caps: this.service.capabilities() })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
        next: result => { this.data.set(result.data); this.caps.set(result.caps); },
        error: err => {
          this.error.set(err.status === 401 || err.status === 403 ?
            'دسترسی به اعضای گروه تأیید نشد.' : 'دریافت اعضای گروه ناموفق بود.');
        },
      });
  }
  canChange(item: GroupMemberItem): boolean {
    return !this.loading() && !this.busy() && !this.blocked() &&
      this.service.canChangeMember(this.data(), item.id, !item.assigned, this.caps());
  }
  change(item: GroupMemberItem): void {
    const data = this.data();
    if (!data || !this.canChange(item)) return;
    const assigned = !item.assigned;
    this.error.set('');
    this.busy.set(true);
    let reload = false;
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'تغییر عضویت گروه',
      message: item.userName + (assigned ? ' به گروه اضافه شود؟' : ' از گروه حذف شود؟') +
        ' دسترسی‌های وابسته ممکن است تغییر کنند.',
      acceptLabel: 'تأیید', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(filter(ok => ok === true),
      switchMap(() => this.data() === data && this.service.canChangeMember(data, item.id, assigned, this.caps()) ?
        this.service.changeMember(data, item.id, assigned) : EMPTY),
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.busy.set(false);
        if (!this.destroyRef.destroyed && (reload || this.groupId.toLowerCase() !== data.groupId.toLowerCase())) this.reload();
      })).subscribe({
        next: result => {
          if (!result || typeof result.version !== 'string' || !/^[A-Za-z0-9+/]{11}=$/.test(result.version)) {
            this.blocked.set(true);
            this.error.set('نتیجه تغییر عضویت تأیید نشد؛ فهرست را دوباره دریافت کنید.');
            return;
          }
          reload = true;
        },
        error: err => {
          this.blocked.set(true);
          this.error.set(err.status === 409 ? 'نسخه گروه تغییر کرده است؛ فهرست را دوباره دریافت کنید.' :
            err.status === 401 || err.status === 403 ? 'مجوز تغییر عضویت تأیید نشد.' :
            'نتیجه تغییر عضویت مشخص نیست؛ پیش از تلاش مجدد فهرست را بررسی کنید.');
        },
      });
  }
}
