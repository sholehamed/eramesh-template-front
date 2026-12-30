import { FeedbackService } from '../services/feedback.service';
import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { FormGroup } from '@angular/forms';
import { defer, finalize, type Observable } from 'rxjs';

/** One per editor. Loading replaces fields, saving keeps their values visible. */
export class FormRequest {
  private readonly feedback = inject(FeedbackService);
  private readonly destroyRef = inject(DestroyRef);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadFailed = signal(false);
  readonly saveFailed = signal(false);

  load<T>(request: () => Observable<T>, patch: (item: T) => void): void {
    if (this.loading() || this.saving()) return;
    this.loadFailed.set(false);
    this.loading.set(true);
    defer(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({ next: patch, error: () => this.loadFailed.set(true) });
  }

  save(form: FormGroup, request: () => Observable<unknown>, done: () => void): void {
    if (this.loading() || this.loadFailed() || this.saving() || form.disabled) return;
    form.markAllAsTouched();
    this.saveFailed.set(false);
    this.saving.set(true);
    defer(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        form.markAsPristine();
        this.feedback.show('success', 'اطلاعات ذخیره شد.');
        done();
      },
      error: () => this.saveFailed.set(true),
    });
  }
}
