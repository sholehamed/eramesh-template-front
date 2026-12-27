import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, Observable, Subscription, filter, finalize, forkJoin, map, switchMap } from 'rxjs';
import { ConfirmDialogComponent, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { GroupCapabilities, GroupMembersPage, GroupRolesPage, GroupsService } from './groups.service';

type AssignmentView = { kind: 'members'; page: GroupMembersPage } | { kind: 'roles'; page: GroupRolesPage };
interface AssignmentRow { id: string; name: string; assigned: boolean; }

@Component({
  selector: 'app-workspace-group-assignments',
  imports: [GridComponent, PageHeaderComponent, MatButtonModule, MatDialogModule, RouterLink],
  templateUrl: './group-assignments.component.html',
})
export class GroupAssignmentsComponent implements OnInit {
  readonly service = inject(GroupsService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private groupId = '';
  private page = 1;
  readonly view = signal<AssignmentView | null>(null);
  readonly data = computed(() => this.view()?.page ?? null);
  readonly isRoles = this.route.snapshot.data['assignment'] === 'roles';
  readonly title = this.isRoles ? 'نقش‌های گروه' : 'اعضای گروه';
  readonly action = this.isRoles ? 'ASSIGN-ROLES' : 'ASSIGN-MEMBERS';
  readonly caps = signal<GroupCapabilities | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly columns: GridColumn[] = [
    { key: 'name', label: this.isRoles ? 'نام نقش' : 'نام کاربری', type: 'text' },
    { key: 'status', label: this.isRoles ? 'تخصیص نقش' : 'عضویت', type: 'text' },
  ];
  readonly list = computed<PagedList | null>(() => {
    const data = this.data();
    if (!data) return null;
    const count = Math.min(data.totalCount, 20000);
    return { data: data.items.map(item => ({ ...item,
        name: 'userName' in item ? item.userName : item.name + (item.isActive ? '' : ' — غیرفعال'),
        status: item.assigned ? (this.isRoles ? 'تخصیص یافته' : 'عضو گروه') : (this.isRoles ? 'تخصیص نیافته' : 'غیرعضو') })),
      pageNumber: data.page, totalPages: Math.max(1, Math.ceil(count / 20)), totalCount: count };
  });
  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.groupId = params.get('groupId') ?? '';
      this.page = 1;
      this.view.set(null);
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
    this.view.set(null);
    this.caps.set(null);
    const view: Observable<AssignmentView> = this.isRoles ?
      this.service.rolePage(this.groupId, page).pipe(map(page => ({ kind: 'roles', page } as const))) :
      this.service.memberPage(this.groupId, page).pipe(map(page => ({ kind: 'members', page } as const)));
    this.request = forkJoin({ view, caps: this.service.capabilities() })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
        next: result => { this.view.set(result.view); this.caps.set(result.caps); },
        error: err => {
          this.error.set(err.status === 401 || err.status === 403 ?
            'دسترسی به ' + this.title + ' تأیید نشد.' : 'دریافت ' + this.title + ' ناموفق بود.');
        },
      });
  }
  private allowed(view: AssignmentView | null, item: AssignmentRow, assigned: boolean): boolean {
    return !!view && (view.kind === 'roles' ?
      this.service.canChangeRole(view.page, item.id, assigned, this.caps()) :
      this.service.canChangeMember(view.page, item.id, assigned, this.caps()));
  }
  canChange(item: AssignmentRow): boolean {
    return !this.loading() && !this.busy() && !this.blocked() && this.allowed(this.view(), item, !item.assigned);
  }
  change(item: AssignmentRow): void {
    const view = this.view();
    if (!view || !this.canChange(item)) return;
    const data = view.page;
    const assigned = !item.assigned;
    this.error.set('');
    this.busy.set(true);
    let reload = false;
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: this.isRoles ? 'تغییر نقش گروه' : 'تغییر عضویت گروه',
      message: item.name + (assigned ? ' به گروه اضافه شود؟' : ' از گروه حذف شود؟') +
        ' دسترسی‌های وابسته ممکن است تغییر کنند.',
      acceptLabel: 'تأیید', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(filter(ok => ok === true),
      switchMap(() => this.view() === view && this.allowed(view, item, assigned) ?
        (view.kind === 'roles' ? this.service.changeRole(view.page, item.id, assigned) :
          this.service.changeMember(view.page, item.id, assigned)) : EMPTY),
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.busy.set(false);
        if (!this.destroyRef.destroyed && (reload || this.groupId.toLowerCase() !== data.groupId.toLowerCase())) this.reload();
      })).subscribe({
        next: result => {
          if (!result || typeof result.version !== 'string' || !/^[A-Za-z0-9+/]{11}=$/.test(result.version)) {
            this.blocked.set(true);
            this.error.set('نتیجه تغییر گروه تأیید نشد؛ فهرست را دوباره دریافت کنید.');
            return;
          }
          reload = true;
        },
        error: err => {
          this.blocked.set(true);
          this.error.set(err.status === 409 ? 'نسخه گروه تغییر کرده است؛ فهرست را دوباره دریافت کنید.' :
            err.status === 401 || err.status === 403 ? 'مجوز تغییر گروه تأیید نشد.' :
            'نتیجه تغییر گروه مشخص نیست؛ پیش از تلاش مجدد فهرست را بررسی کنید.');
        },
      });
  }
}
