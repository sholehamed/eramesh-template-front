import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { finalize } from 'rxjs';
import { BaseFormComponent } from '../../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../../shared/components/input-string.component';
import { PageHeaderComponent } from '../../../../shared/components/grid-components';
import { AdminsService } from '../admins.service';

@Component({
  selector: 'app-admin-form',
  imports: [ReactiveFormsModule, MatButtonModule, MatCardModule, CustomInputComponent, PageHeaderComponent],
  templateUrl: './admin-form.component.html',
})
export class AdminFormComponent extends BaseFormComponent {
  override backUrl = ['/system/admins'];
  private readonly service = inject(AdminsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly error = signal('');
  override form = new FormGroup({
    userName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^[a-zA-Z0-9][a-zA-Z0-9._+\-]{2,99}$/)] }),
    firstName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    lastName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(256)] }),
  });
  readonly requiredErrors = [{ type: 'required', message: 'این فیلد الزامی است.' }, { type: 'pattern', message: 'مقدار واردشده معتبر نیست.' }, { type: 'maxlength', message: 'مقدار بیش از حد طولانی است.' }];
  readonly emailErrors = [...this.requiredErrors, { type: 'email', message: 'ایمیل معتبر وارد کنید.' }];

  submit(): void {
    if (this.isSaving) return;
    this.form.markAllAsTouched();
    if (this.form.invalid || this.form.pending) return;
    this.error.set('');
    this.isSaving = true;
    this.form.disable();
    this.service.create(this.form).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.isSaving = false;
      this.form.enable();
    })).subscribe({
      next: account => {
        if (!account?.id || account.isActive !== false) {
          this.error.set('پاسخ ایجاد حساب معتبر نیست. فهرست را بررسی کنید.');
          return;
        }
        this.form.markAsPristine();
        this.back();
      },
      error: err => this.error.set(err.status === 409 ? 'نام کاربری یا ایمیل تکراری است.' :
        err.status === 403 ? 'ایجاد مدیر مجاز یا فعال نیست.' :
        'ایجاد حساب تأیید نشد. پیش از تلاش مجدد فهرست را بررسی کنید.'),
    });
  }
}
