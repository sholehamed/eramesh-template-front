import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { finalize, Subscription } from 'rxjs';
import { GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { RoleCapabilities, RoleRow, RolesService } from './roles.service';

@Component({
  selector: 'app-workspace-role-list',
  imports: [GridComponent, PageHeaderComponent, MatButtonModule, RouterLink],
  templateUrl: './role-list.component.html',
})
export class RoleListComponent implements OnInit {
  readonly service = inject(RolesService);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  readonly list = signal<PagedList | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly caps = signal<RoleCapabilities | null>(null);
  readonly columns: GridColumn[] = [
    { key: 'name', label: 'نام نقش', type: 'text' },
    { key: 'description', label: 'توضیحات', type: 'text' },
    { key: 'roleType', label: 'نوع نقش', type: 'text' },
    { key: 'status', label: 'وضعیت', type: 'text' },
  ];
  ngOnInit(): void {
    this.service.capabilities().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: caps => this.caps.set(caps), error: () => this.caps.set(null),
    });
    this.loadPage(1);
  }
  canManage(row: RoleRow): boolean {
    return row.isOwner === false && !!row.version &&
      (this.service.allows('UPDATE', this.caps()) || this.service.allows('CHANGE-STATE', this.caps()));
  }
  load(query: GridQuery): void { this.loadPage(query.pageNumber); }
  loadPage(page: number): void {
    this.request?.unsubscribe();
    this.error.set('');
    this.loading.set(true);
    this.request = this.service.list(page).pipe(takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false))).subscribe({
        next: data => {
          if (!data || !Array.isArray(data.items) || data.page !== page || data.items.length > 20 ||
              typeof data.hasNext !== 'boolean' || !Number.isInteger(data.totalCount) || data.totalCount < 0 ||
              data.items.some(row => !row || typeof row.name !== 'string' ||
                typeof row.isOwner !== 'boolean' || typeof row.isActive !== 'boolean')) {
            this.list.set(null);
            this.error.set('پاسخ فهرست نقش‌ها معتبر نیست.');
            return;
          }
          const count = Math.min(data.totalCount, 20000);
          this.list.set({ data: data.items.map(row => ({ ...row,
            roleType: row.isOwner ? 'مالک' : 'عادی', status: row.isActive ? 'فعال' : 'غیرفعال' })),
            pageNumber: page, totalPages: Math.max(1, Math.ceil(count / 20)), totalCount: count });
        },
        error: err => {
          this.list.set(null);
          this.error.set(err.status === 401 || err.status === 403 ?
            'دسترسی به نقش‌ها تأیید نشد.' : 'دریافت نقش‌ها ناموفق بود.');
        },
      });
  }
}
