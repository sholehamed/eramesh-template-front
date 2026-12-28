import { Component, DestroyRef, OnInit, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, Subscription, finalize, switchMap } from 'rxjs';
import { ConfirmDialogComponent, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { BranchMember, BranchesService, ScopedBranchMemberPage } from './branches.service';

@Component({
  selector: 'app-workspace-branch-members',
  imports: [GridComponent, PageHeaderComponent, MatButtonModule, MatDialogModule, RouterLink],
  templateUrl: './branch-members.component.html',
})
export class BranchMembersComponent implements OnInit {
  readonly service = inject(BranchesService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private id = '';
  private page = 1;
  readonly view = signal<ScopedBranchMemberPage | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly columns: GridColumn[] = [
    { key: 'userName', label: 'نام کاربری', type: 'text' },
    { key: 'accountStatus', label: 'حساب', type: 'text' },
    { key: 'status', label: 'تخصیص شعبه', type: 'text' },
  ];
  readonly list = computed<PagedList | null>(() => {
    const view = this.view();
    if (!view) return null;
    const count = Math.min(view.totalCount, 20000);
    return { data: view.items.map(item => ({ ...item, accountStatus: item.isActive ? 'فعال' : 'غیرفعال',
      status: item.assigned ? 'تخصیص یافته' : 'تخصیص نیافته' })),
      pageNumber: view.page, totalPages: Math.max(1, Math.ceil(count / 20)), totalCount: count };
  });
  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.id = params.get('branchId') ?? '';
      this.page = 1;
      this.view.set(null);
      if (!this.busy()) this.reload();
    });
  }
  load(query: GridQuery): void { if (!this.blocked()) { this.page = query.pageNumber; this.reload(); } }
  reload(): void {
    if (this.busy()) return;
    this.request?.unsubscribe();
    this.loading.set(true);
    this.blocked.set(false);
    this.error.set('');
    this.view.set(null);
    this.request = this.service.memberPage(this.id, this.page)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
        next: result => this.view.set(result),
        error: err => this.error.set(err.status === 401 || err.status === 403 ?
          'دسترسی به اعضای شعبه تأیید نشد.' : 'دریافت اعضای شعبه ناموفق بود.'),
      });
  }
  change(item: BranchMember): void {
    const view = this.view();
    if (!view || this.loading() || this.busy() || this.blocked() || !this.service.canAssignMembers()) return;
    const assigned = !item.assigned;
    this.busy.set(true);
    this.error.set('');
    let reload = false;
    this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
      title: 'تغییر تخصیص شعبه',
      message: item.userName + (assigned ? ' به این شعبه تخصیص داده شود؟' : ' از این شعبه لغو تخصیص شود؟'),
      acceptLabel: 'تأیید', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(switchMap(ok => ok === true && this.view() === view ?
      this.service.changeMember(view, item.id, assigned) : EMPTY),
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.busy.set(false);
        if (!this.destroyRef.destroyed && (reload || this.id !== view.branchId)) this.reload();
      })).subscribe({
        next: () => { reload = true; },
        error: err => {
          this.blocked.set(true);
          this.error.set(err.status === 409 ? 'نسخه شعبه تغییر کرده است؛ فهرست را دوباره دریافت کنید.' :
            'نتیجه تخصیص تأیید نشد؛ قبل از تلاش دوباره فهرست را بررسی کنید.');
        },
      });
  }
}
