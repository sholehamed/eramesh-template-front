import { LoadingButtonComponent } from '../../../../shared/components/loading-button.component';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { finalize, Observable } from 'rxjs';
import { CustomInputComponent, CustomToggleComponent } from '../../../../shared/components/form-components';
import { MenuApiService } from '../menu-management.service';
import { MenuCategoryDto, validMenuVersion } from '../menu-management.model';

@Component({
  selector: 'app-menu-category-dialog',
  standalone: true,
  imports: [LoadingButtonComponent, ReactiveFormsModule, MatDialogModule, MatButtonModule, CustomInputComponent, CustomToggleComponent],
  template: `
    <h2 mat-dialog-title>{{ data ? 'ویرایش دسته‌بندی' : 'دسته‌بندی جدید' }}</h2>
    <mat-dialog-content [formGroup]="form">
      @if (error()) { <p role="alert">{{ error() }}</p> }
      <app-custom-input controlName="title" label="عنوان دسته‌بندی" [validationErrors]="[{type:'required',message:'عنوان الزامی است'},{type:'maxlength',message:'عنوان بیش از حد طولانی است'},{type:'pattern',message:'عنوان معتبر وارد کنید'}]" />
      <app-custom-input controlName="order" type="number" label="ترتیب نمایش" [validationErrors]="[{type:'min',message:'ترتیب معتبر نیست'},{type:'max',message:'ترتیب بیش از حد مجاز است'},{type:'pattern',message:'عدد صحیح وارد کنید'}]" />
      <app-custom-toggle controlName="isActive" label="فعال" />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [disabled]="busy()" (click)="cancel()">انصراف</button>
      <app-loading-button label="ذخیره" loadingLabel="در حال ذخیره…" [loading]="busy()"
        [disabled]="form.invalid || needsReload() || (data !== null && !versionValid)" (action)="save()" />
    </mat-dialog-actions>
  `
})
export class MenuCategoryDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(MenuApiService);
  private readonly dialogRef = inject(MatDialogRef<MenuCategoryDialogComponent>);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<MenuCategoryDto | null>(MAT_DIALOG_DATA);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly needsReload = signal(false);
  get versionValid(): boolean { return validMenuVersion(this.data?.rowVersion); }
  readonly form = this.fb.nonNullable.group({
    title: [this.data?.title ?? '', [Validators.required, Validators.maxLength(150), Validators.pattern(/\S/)]],
    order: [this.data?.order ?? 1, [Validators.required, Validators.min(0), Validators.max(32767), Validators.pattern(/^\d+$/)]],
    isActive: [this.data?.isActive ?? true],
  });

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy() || this.needsReload() || (this.data && !this.versionValid)) return;
    this.error.set('');
    this.busy.set(true);
    this.dialogRef.disableClose = true;
    const payload = { ...this.form.getRawValue(), title: this.form.controls.title.value.trim(), order: Number(this.form.controls.order.value) };
    const request: Observable<unknown> = this.data ? this.api.updateCategory(this.data.id, { ...payload, expectedVersion: this.data.rowVersion }) : this.api.createCategory(payload);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.busy.set(false);
      this.dialogRef.disableClose = false;
    })).subscribe({
      next: () => this.dialogRef.close(true),
      error: err => {
        if (err.status === 409 || err.status === 404) {
          this.needsReload.set(true);
          this.error.set('اطلاعات تغییر کرده است؛ پنجره را ببندید و دوباره باز کنید.');
        } else this.error.set('ذخیره دسته‌بندی تأیید نشد.');
      },
    });
  }

  cancel(): void { if (!this.busy()) this.dialogRef.close(false); }
}
