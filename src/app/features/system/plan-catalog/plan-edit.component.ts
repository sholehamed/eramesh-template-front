import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/input-string.component';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { CommercialModule, DraftDetails, PlanCatalogService, Price } from './plan-catalog.service';

@Component({
  selector: 'app-plan-edit',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatCheckboxModule, CustomInputComponent, PageHeaderComponent],
  template: `
    <app-page-header />
    @if (loading()) { <p role="status">در حال دریافت پیش‌نویس...</p> }
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (draft(); as current) {
      <form [formGroup]="form" (ngSubmit)="submit()">
        <mat-card class="mb-25 p-3">
          <h5>{{ current.planCode }} — نسخه {{ current.versionNumber }}</h5>
          <div class="row">
            <div class="col-md-6"><app-custom-input controlName="displayTitle" label="عنوان نمایشی"
              [validationErrors]="requiredErrors" /></div>
            <div class="col-md-6"><app-custom-input controlName="displaySubtitle" label="زیرعنوان" /></div>
            <div class="col-md-6"><app-custom-input controlName="badgeText" label="نشان پلن" /></div>
            <div class="col-md-6"><app-custom-input controlName="displayOrder" type="number" label="ترتیب نمایش" /></div>
          </div>
          <mat-checkbox formControlName="isRecommended">پلن پیشنهادی</mat-checkbox>
        </mat-card>
        <mat-card class="mb-25 p-3">
          <h5>قیمت‌ها (ریال)</h5>
          <div class="row">
            <div class="col-md-6"><app-custom-input controlName="monthly" type="number" label="ماهانه (اختیاری)"
              [validationErrors]="priceErrors" /></div>
            <div class="col-md-6"><app-custom-input controlName="yearly" type="number" label="سالانه (اختیاری)"
              [validationErrors]="priceErrors" /></div>
          </div>
          <p>خالی گذاشتن مبلغ، آن دوره را حذف می‌کند. وضعیت و زمان‌بندی قیمت موجود بدون تغییر می‌ماند.</p>
        </mat-card>
        <mat-card class="mb-25 p-3">
          <h5>ماژول‌های تجاری مستقیم</h5>
          @for (module of modules(); track module.code) {
            <mat-checkbox [checked]="selectedModules().includes(module.code)" [disabled]="isSaving || blocked()"
              (change)="toggleModule(module.code, $event.checked)">{{ module.title }}</mat-checkbox>
          } @empty { <p>ماژول تجاری ثبت‌شده‌ای برای این محصول وجود ندارد.</p> }
          @if (current.parentPlanVersionId) { <p>ماژول‌های ارث‌رسیده از والد در این بخش تغییر نمی‌کنند.</p> }
          @if (current.content.capabilities?.length || current.content.displayItems?.length) {
            <p>قابلیت‌ها و آیتم‌های نمایشی موجود بدون تغییر حفظ می‌شوند؛ حذف ماژول وابسته ممکن است توسط سرور رد شود.</p>
          }
        </mat-card>
        <button mat-flat-button type="submit" [disabled]="isSaving || blocked() || form.invalid || !form.dirty">ذخیره پیش‌نویس</button>
        <button mat-button type="button" [disabled]="isSaving" (click)="back()">بازگشت</button>
      </form>
    } @else if (!loading()) {
      <button mat-button (click)="back()">بازگشت به پلن‌ها</button>
    }
  `,
})
export class PlanEditComponent extends BaseFormComponent {
  override backUrl = ['/system/plan-catalog'];
  private readonly service = inject(PlanCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly draft = signal<DraftDetails | null>(null);
  readonly modules = signal<CommercialModule[]>([]);
  readonly selectedModules = signal<string[]>([]);
  readonly loading = signal(true);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly requiredErrors = [{ type: 'required', message: 'وارد کردن این مقدار الزامی است' },
    { type: 'maxlength', message: 'طول مقدار بیش از حد مجاز است' }];
  readonly priceErrors = [{ type: 'min', message: 'مبلغ نمی‌تواند منفی باشد' },
    { type: 'max', message: 'مبلغ بیشتر از حد مجاز است' }];
  override form = new FormGroup({
    displayTitle: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    displaySubtitle: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    badgeText: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    displayOrder: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0), Validators.max(10000)] }),
    isRecommended: new FormControl(false, { nonNullable: true }),
    monthly: new FormControl<number | null>(null, [Validators.min(0), Validators.max(1000000000000)]),
    yearly: new FormControl<number | null>(null, [Validators.min(0), Validators.max(1000000000000)]),
  });

  constructor() {
    super(inject(MatDialog));
    const versionId = this.route.snapshot.paramMap.get('versionId') ?? '';
    this.service.edit(versionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.loading.set(false);
        const d = result.draft;
        const content = d.content;
        if (!Array.isArray(content.prices) || !Array.isArray(content.moduleCodes) ||
          !Array.isArray(content.capabilities) || !Array.isArray(content.displayItems) ||
          content.prices.some(p => p.currency !== 'IRR' || !['monthly', 'yearly'].includes(p.billingCycle)) ||
          new Set(content.prices.map(p => p.billingCycle)).size !== content.prices.length) {
          this.error.set('ساختار قیمت یا پیش‌نویس توسط این ویرایشگر پشتیبانی نمی‌شود.'); return;
        }
        // Keep unavailable existing modules visible so they are not silently dropped.
        const modules = [...result.modules, ...content.moduleCodes.filter(code => !result.modules.some(m => m.code === code))
          .map(code => ({ code, title: code + ' (غیرقابل عرضه)' }))];
        this.modules.set(modules);
        this.selectedModules.set([...content.moduleCodes]);
        this.form.patchValue({
          displayTitle: content.displayTitle, displaySubtitle: content.displaySubtitle ?? '',
          badgeText: content.badgeText ?? '', displayOrder: content.displayOrder,
          isRecommended: content.isRecommended,
          monthly: content.prices.find(p => p.billingCycle === 'monthly')?.amount ?? null,
          yearly: content.prices.find(p => p.billingCycle === 'yearly')?.amount ?? null,
        });
        this.form.markAsPristine(); this.draft.set(d);
      },
      error: () => { this.loading.set(false); this.error.set('دریافت پیش‌نویس ناموفق بود.'); },
    });
  }

  toggleModule(code: string, checked: boolean) {
    if (this.isSaving || this.blocked()) return;
    this.selectedModules.update(current => checked ? [...new Set([...current, code])] : current.filter(x => x !== code));
    this.form.markAsDirty();
  }
  override get hasPendingChanges() { return this.isSaving || super.hasPendingChanges; }
  override canDeactivate() { return this.isSaving ? false : super.canDeactivate(); }

  submit() {
    const current = this.draft();
    if (!current || this.isSaving || this.blocked()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    if (!value.displayTitle.trim() || !Number.isInteger(value.displayOrder)) {
      this.error.set('عنوان و ترتیب نمایش معتبر نیست.'); return;
    }
    const prices: Price[] = [];
    for (const [billingCycle, amount] of [['monthly', value.monthly], ['yearly', value.yearly]] as const) {
      if (amount !== null) {
        if (!Number.isFinite(amount) || amount < 0 || amount > 1000000000000) {
          this.error.set('مبلغ معتبر نیست.'); return;
        }
        prices.push({ billingCycle, currency: 'IRR', amount });
      }
    }
    this.isSaving = true; this.error.set(''); this.form.disable();
    this.service.save(current.id, {
      ...current.content, displayTitle: value.displayTitle.trim(),
      displaySubtitle: value.displaySubtitle.trim() || null, badgeText: value.badgeText.trim() || null,
      displayOrder: value.displayOrder, isRecommended: value.isRecommended,
      moduleCodes: this.selectedModules(), prices,
    }, current.fingerprint).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.isSaving = false; this.form.markAsPristine(); this.back(); },
      error: () => {
        this.isSaving = false; this.blocked.set(true);
        this.error.set('ذخیره تأیید نشد؛ ممکن است پیش‌نویس تغییر کرده باشد. برای بررسی و ادامه، پیش‌نویس را مجدداً باز کنید.');
      },
    });
  }
}
