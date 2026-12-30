import { DestroyRef, inject, signal, type WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, type Observable, type Subscription } from 'rxjs';
import type { PagedList } from './grid.component';

/** One instance per grid owner, created in its injection context. */
export class GridRequest {
  readonly loading = signal(true);
  readonly error = signal('');
  readonly allowRetry = signal(true);
  private readonly destroyRef = inject(DestroyRef);
  private active?: Subscription;

  constructor(private readonly list: WritableSignal<PagedList | null>) {}

  load(request: Observable<PagedList>): void {
    this.active?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.allowRetry.set(true);
    this.active = request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: page => this.list.set({ ...page, data: page.data ?? [] }),
      error: err => {
        this.list.set(null);
        const denied = err?.status === 401 || err?.status === 403;
        this.allowRetry.set(!denied);
        this.error.set(denied ? 'دسترسی به این فهرست مجاز نیست.' : 'دریافت اطلاعات ناموفق بود.');
      },
    });
  }
}
