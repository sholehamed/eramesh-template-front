import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { finalize, switchMap, throwError } from 'rxjs';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { GridColumn, GridComponent, PageHeaderComponent, PagedList } from '../../../shared/components/grid-components';
import { createSystemUiAccessState, hasSystemUiAccess, SystemUiAccessService } from '../../../shared/services/system-ui-access.service';
import { ControlTowerService, SanitizedTrace, validTrace, validTraceId } from './control-tower.service';

const pageKey = 'system.control-tower';
const actionKey = 'system.control-tower.action.read-trace';

@Component({
  selector: 'app-control-tower',
  imports: [LoadingButtonComponent, ReactiveFormsModule, MatButtonModule, MatCardModule, CustomInputComponent, PageHeaderComponent, GridComponent],
  templateUrl: './control-tower.component.html',
})
export class ControlTowerComponent implements OnInit {
  readonly uiAccess = createSystemUiAccessState();
  private readonly accessService = inject(SystemUiAccessService);
  private readonly service = inject(ControlTowerService);
  private readonly destroyRef = inject(DestroyRef);
  readonly form = new FormGroup({
    traceId: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(32),
      control => validTraceId(control.value) ? null : { traceId: true }] }),
  });
  readonly validationErrors = [{ type: 'required', message: 'شناسه ردیابی الزامی است.' }, { type: 'traceId', message: 'شناسه باید ۳۲ نویسه هگزادسیمال و غیرصفر باشد.' }];
  readonly result = signal<SanitizedTrace | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly columns: GridColumn[] = [
    { key: 'name', label: 'عملیات', type: 'text' },
    { key: 'category', label: 'نوع', type: 'text' },
    { key: 'spanId', label: 'شناسه Span', type: 'text' },
    { key: 'parentSpanId', label: 'شناسه والد', type: 'text' },
    { key: 'started', label: 'شروع (UTC)', type: 'text' },
    { key: 'durationMs', label: 'مدت (ms)', type: 'text' },
    { key: 'status', label: 'نتیجه', type: 'text' },
    { key: 'route', label: 'الگوی مسیر', type: 'text' },
    { key: 'dbClient', label: 'کلاینت دیتابیس', type: 'text' },
  ];
  readonly rows = computed<PagedList | null>(() => {
    const trace = this.result();
    if (!trace) return null;
    const data = trace.spans.map(s => ({
      spanId: s.spanId, parentSpanId: s.parentSpanId ?? '—', name: s.name, category: s.category,
      started: this.dateLabel(s.startedAtUtc), durationMs: s.durationMs, status: s.error ? 'خطا' : 'بدون خطای ثبت‌شده',
      route: this.safeLabel(s.attributes['http.route']), dbClient: this.safeLabel(s.attributes['foundation.db.client']),
    }));
    return { data, pageNumber: 1, totalPages: 1, totalCount: data.length };
  });
  ngOnInit(): void {
    this.uiAccess.load();
    this.form.controls.traceId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.result.set(null);
      this.error.set('');
    });
  }
  canSearch(): boolean { return this.uiAccess.allows(pageKey, actionKey); }
  search(): void {
    this.form.markAllAsTouched();
    if (this.loading() || !this.canSearch() || this.form.invalid) return;
    const id = this.form.controls.traceId.value.toLowerCase();
    this.result.set(null);
    this.error.set('');
    this.loading.set(true);
    this.form.disable({ emitEvent: false });
    // Fresh decision before each sensitive lookup; API independently checks live SuperAdmin and permission.
    this.accessService.snapshot().pipe(
      switchMap(snapshot => hasSystemUiAccess(snapshot, pageKey, actionKey) ?
        this.service.readTrace(id) : throwError(() => ({ status: 403 }))),
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.form.enable({ emitEvent: false });
        this.loading.set(false);
      }),
    ).subscribe({
      next: trace => {
        if (validTrace(trace, id)) this.result.set(trace);
        else this.error.set('پاسخ ردیابی معتبر نیست.');
      },
      error: err => {
        this.result.set(null);
        this.error.set(err.status === 401 || err.status === 403 ? 'مجوز مشاهده ردیابی تأیید نشد.' :
          err.status === 404 ? 'ردیابی یافت نشد یا دیگر نگهداری نمی‌شود.' :
          err.status === 400 ? 'شناسه ردیابی معتبر نیست.' :
          err.status === 429 ? 'تعداد درخواست‌ها بیش از حد مجاز است.' : 'سرویس ردیابی در دسترس نیست.');
      },
    });
  }
  clear(): void { if (!this.loading()) this.form.reset({ traceId: '' }); }
  dateLabel(value: string): string {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' }).format(new Date(value));
  }
  private safeLabel(value: unknown): string {
    return typeof value === 'string' && /^[a-zA-Z0-9_./{} -]{1,120}$/.test(value) ? value : '—';
  }
}
