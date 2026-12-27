import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { finalize } from 'rxjs';
import { GridColumn, GridComponent, GridQuery, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { BranchesService, WorkspaceBranch } from './branches.service';

@Component({
  selector: 'app-workspace-branch-list',
  imports: [GridComponent, PageHeaderComponent, MatButtonModule, RouterLink],
  templateUrl: './branch-list.component.html',
})
export class BranchListComponent implements OnInit {
  readonly service = inject(BranchesService);
  private readonly destroyRef = inject(DestroyRef);
  readonly branches = signal<WorkspaceBranch[] | null>(null);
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
  readonly rows = computed<PagedList | null>(() => {
    const branches = this.branches();
    if (!branches) return null;
    const q = this.query();
    const search = q.filters.find(f => f.filterBy === '__global')?.value.trim().toLocaleLowerCase('fa') ?? '';
    const filtered = branches.filter(b => !search || [b.name, b.city, b.address, b.phone ?? ''].some(v => v.toLocaleLowerCase('fa').includes(search)));
    const totalPages = Math.max(1, Math.ceil(filtered.length / q.pageSize));
    const pageNumber = Math.min(q.pageNumber, totalPages);
    return { pageNumber, totalPages, totalCount: filtered.length,
      data: filtered.slice((pageNumber - 1) * q.pageSize, pageNumber * q.pageSize).map(b => ({ ...b, type: b.isMain ? 'اصلی' : 'فرعی' })) };
  });
  ngOnInit(): void { this.load(); }
  load(): void {
    if (this.loading()) return;
    this.branches.set(null);
    this.error.set('');
    this.loading.set(true);
    this.service.list().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: rows => Array.isArray(rows) ? this.branches.set(rows) : this.error.set('پاسخ فهرست معتبر نیست.'),
      error: err => this.error.set(err.status === 401 || err.status === 403 ? 'دسترسی به شعب تأیید نشد.' : 'دریافت شعب ناموفق بود.'),
    });
  }
}
