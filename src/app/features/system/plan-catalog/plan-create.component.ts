import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { FeedbackService } from '../../../shared/services/feedback.service';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/input-string.component';
import { CustomSelectComponent } from '../../../shared/components/input-select.component';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { PlanCatalogService } from './plan-catalog.service';

@Component({
  selector: 'app-plan-create',
  imports: [LoadingButtonComponent, ReactiveFormsModule, MatCardModule, MatButtonModule, CustomInputComponent, CustomSelectComponent, PageHeaderComponent],
  template: `
    <app-page-header />
    <mat-card class="mb-25 p-3">
      <h5>۱. مشخصات پلن</h5>
      @if (loading()) { <p role="status">در حال دریافت اطلاعات...</p> }
      @if (error()) { <p role="alert">{{ error() }}</p> }
      @if (ready()) {
        <form [formGroup]="form" (ngSubmit)="submit()">
          <div class="row">
            <div class="col-md-6"><app-custom-input controlName="code" label="کد یکتای پلن (لاتین)"
              [validationErrors]="codeErrors" /></div>
            <div class="col-md-6"><app-custom-input controlName="name" label="نام داخلی پلن"
              [validationErrors]="requiredErrors" /></div>
            <div class="col-md-6"><app-custom-input controlName="displayTitle" label="عنوان نمایشی"
              [validationErrors]="requiredErrors" /></div>
            <div class="col-md-6"><app-custom-input controlName="displaySubtitle" label="زیرعنوان" /></div>
            <div class="col-12"><app-custom-input controlName="description" label="توضیحات داخلی" /></div>
            @if (parents().length) {
              <div class="col-md-6"><app-custom-select controlName="parentPlanVersionId"
                [options]="parents()" label="نسخه منتشرشده پلن والد (اختیاری)"
                [showNeutralOption]="true" neutralOptionLabel="بدون والد" /></div>
            }
          </div>
          <p>پلن تا انتشار قابل خرید نیست. پس از ذخیره، در صورت داشتن دسترسی ویرایش، به مرحله قیمت‌گذاری و امکانات می‌روید.</p>
          <app-loading-button type="submit" [loading]="isSaving" [disabled]="form.invalid || blocked()"
            [label]="canEdit() ? 'ذخیره و ادامه' : 'ذخیره پیش‌نویس'" loadingLabel="در حال ذخیره…" />
          <button mat-button type="button" [disabled]="isSaving" (click)="back()">بازگشت</button>
        </form>
      } @else if (!loading()) {
        <button mat-button (click)="back()">بازگشت به پلن‌ها</button>
      }
    </mat-card>
  `,
})
export class PlanCreateComponent extends BaseFormComponent {
  override backUrl = ['/system/plan-catalog'];
  private readonly feedback = inject(FeedbackService);
  private readonly service = inject(PlanCatalogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly loading = signal(true);
  readonly ready = signal(false);
  readonly canEdit = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly parents = signal<{ id: string; name: string }[]>([]);
  readonly requiredErrors = [{ type: 'required', message: 'وارد کردن این مقدار الزامی است' },
    { type: 'maxlength', message: 'طول مقدار بیش از حد مجاز است' }];
  readonly codeErrors = [...this.requiredErrors, { type: 'pattern', message: 'حروف کوچک انگلیسی، عدد و خط تیره؛ حداکثر ۲۰ نویسه' }];
  override form = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(20), Validators.pattern(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/)] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    displayTitle: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    displaySubtitle: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    parentPlanVersionId: new FormControl<string | null>(null),
  });

  constructor() {
    super(inject(MatDialog));
    this.service.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.loading.set(false);
        if (!result.canCreate) { this.error.set('دسترسی ایجاد پلن وجود ندارد.'); return; }
        this.canEdit.set(result.canEdit);
        this.parents.set(result.plans.filter(p => p.isActive && p.latestPublishedVersionId)
          .map(p => ({ id: p.latestPublishedVersionId!, name: p.name })));
        this.ready.set(true);
      },
      error: () => { this.loading.set(false); this.error.set('دریافت اطلاعات ناموفق بود.'); },
    });
  }

  override get hasPendingChanges() { return this.isSaving || super.hasPendingChanges; }
  override canDeactivate() { return this.isSaving ? false : super.canDeactivate(); }
  submit() {
    if (!this.ready() || this.isSaving || this.blocked()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const value = this.form.getRawValue();
    if (!value.name.trim() || !value.displayTitle.trim()) {
      this.error.set('نام و عنوان نباید خالی باشند.'); return;
    }
    if (value.parentPlanVersionId && !this.parents().some(p => p.id === value.parentPlanVersionId)) {
      this.error.set('نسخه والد معتبر نیست.'); return;
    }
    this.isSaving = true; this.error.set('');
    this.form.disable();
    this.service.create({ ...value, name: value.name.trim(), displayTitle: value.displayTitle.trim(),
      description: value.description.trim() || null, displaySubtitle: value.displaySubtitle.trim() || null })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          this.isSaving = false; this.blocked.set(true); this.form.markAsPristine();
          this.feedback.show('success', 'پیش‌نویس پلن ذخیره شد.');
          if (this.canEdit() && result.id) {
            void this.router.navigate(['/system/plan-catalog', result.id, 'edit']);
          } else this.back();
        },
        error: () => {
          this.isSaving = false; this.blocked.set(true);
          this.error.set('ذخیره تأیید نشد. برای جلوگیری از ایجاد تکراری، به فهرست برگردید و وضعیت را بررسی کنید.');
        },
      });
  }
}
