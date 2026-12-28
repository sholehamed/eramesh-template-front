import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, finalize, Subscription, switchMap } from 'rxjs';
import { ConfirmDialogComponent, GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { BranchesService } from './branches.service';

@Component({
  selector: 'app-workspace-branch-list',
  imports: [GridComponent, PageHeaderComponent, MatButtonModule, RouterLink, MatDialogModule],
  templateUrl: './branch-list.component.html',
})
export class BranchListComponent implements OnInit {
  readonly service = inject(BranchesService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private readonly dialog = inject(MatDialog);
  readonly changingMain = signal(false);
  readonly changeError = signal('');
  readonly notice = signal('');
  readonly rows = signal<PagedList | null>(null);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly query = signal<GridQuery>({ pageNumber: 1, pageSize: 10, filters: [] });
  readonly columns: GridColumn[] = [
    { key: 'name', label: 'نام شعبه', type: 'text' },
    { key: 'city', label: 'شهر', type: 'text' },
    { key: 'address', label: 'نشانی', type: 'text' },
    { key: 'phone', label: 'تلفن', type: 'text' },
    { key: 'type', label: 'نوع شعبه', type: 'text' },
  ];
  ngOnInit(): void { this.load(); }
  changeMain(id: string): void {
    if (this.loading() || this.changingMain() || !this.service.canChangeMain()) return;
    this.changingMain.set(true);
    this.changeError.set('');
    this.notice.set('');
    let attempted = false;
    this.service.previewMain(id).pipe(
      switchMap(preview => this.dialog.open(ConfirmDialogComponent, { width: '400px', data: {
        title: 'تغییر شعبه اصلی',
        message: 'شعبه «' + preview.target.name + '» جایگزین «' + preview.currentMain.name +
          '» به عنوان شعبه اصلی می‌شود. کاربران، داده‌ها و عضویت‌ها جابه‌جا نمی‌شوند.',
        acceptLabel: 'تغییر شعبه اصلی', cancelLabel: 'انصراف',
      } }).afterClosed().pipe(switchMap(ok => {
        if (ok !== true) return EMPTY;
        attempted = true;
        return this.service.changeMain(id, preview);
      }))),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.changingMain.set(false);
        if (attempted && !this.destroyRef.destroyed) this.load();
      }),
    ).subscribe({
      next: () => this.notice.set('شعبه اصلی تغییر کرد.'),
      error: err => this.changeError.set(err.status === 401 || err.status === 403 ? 'مجوز تغییر شعبه اصلی تأیید نشد.' :
        err.status === 409 ? 'شعبه اصلی یا اطلاعات آن تغییر کرده است؛ فهرست را دوباره بررسی کنید.' :
        err.status === 404 ? 'شعبه یافت نشد.' : 'نتیجه عملیات تأیید نشد؛ قبل از تلاش دوباره وضعیت شعب را بررسی کنید.'),
    });
  }
  load(query: GridQuery = this.query()): void {
    // Shared grid emits a new query on page/filter changes. Cancel older HTTP
    // responses so rapid typing cannot overwrite the latest result.
    this.request?.unsubscribe();
    const search = query.filters.find(f => f.filterBy === '__global')?.value.trim() ?? '';
    this.query.set({ pageNumber: query.pageNumber, pageSize: query.pageSize,
      filters: search ? [{ filterBy: '__global', value: search, operatorType: 'Contains' }] : [] });
    this.rows.set(null);
    this.error.set('');
    this.loading.set(true);
    this.request = this.service.page(query.pageNumber, query.pageSize, search)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
        next: result => {
          this.query.update(q => ({ ...q, pageNumber: result.page }));
          this.rows.set({ pageNumber: result.page, totalPages: Math.max(1, Math.ceil(result.totalCount / query.pageSize)),
            totalCount: result.totalCount, data: result.items.map(b => ({ ...b, type: b.isMain ? 'اصلی' : 'فرعی' })) });
        },
        error: err => this.error.set(err.status === 401 || err.status === 403 ? 'دسترسی به شعب تأیید نشد.' :
          err.status === 400 ? 'عبارت جستجو یا صفحه معتبر نیست (حداکثر ۱۲۰ کاراکتر).' :
          err.status === 502 ? 'پاسخ فهرست معتبر نیست.' : 'دریافت شعب ناموفق بود.'),
      });
  }
}
