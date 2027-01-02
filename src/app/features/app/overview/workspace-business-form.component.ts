import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn } from '@angular/forms';
import { LoadingButtonComponent } from '../../../shared/components/loading-button.component';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { finalize, switchMap } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BusinessProfile, WorkspaceBusinessService } from './workspace-business.service';

const trimmed = (max: number, required = true): ValidatorFn => control => {
  const value = String(control.value ?? '').trim();
  return required && !value ? { required: true } : value.length > max ? { maxlength: true } :
    /\p{Cc}/u.test(value) ? { pattern: true } : null;
};
@Component({
  selector: 'app-workspace-business-form',
  imports: [LoadingButtonComponent, PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, MatButtonModule, MatCardModule],
  template: `
    <app-page-header />
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (busy()) { <p role="status">در حال پردازش...</p> }
    @if (profile()) {
      <mat-card class="mb-25 border-radius action-surface"><mat-card-content>
        <form [formGroup]="form" (ngSubmit)="save()">
          <div class="row">
            <app-custom-input class="col-sm-6" controlName="displayName" label="نام نمایشی کسب‌وکار" [validationErrors]="errors" />
            <app-custom-input class="col-sm-6" controlName="city" label="شهر" [validationErrors]="errors" />
            <app-custom-input class="col-sm-12" controlName="address" label="نشانی" [validationErrors]="errors" />
            <app-custom-input class="col-sm-6" controlName="phone" label="شماره تماس" [validationErrors]="errors" />
          </div>
          <div class="action-toolbar">
            <app-loading-button type="submit" label="ذخیره" [loading]="busy()" [disabled]="blocked() || form.invalid || !form.dirty" />
            <button mat-stroked-button type="button" [disabled]="busy()" (click)="back()">بازگشت</button>
          </div>
        </form>
      </mat-card-content></mat-card>
    } @else { <button mat-button type="button" [disabled]="busy()" (click)="back()">بازگشت</button> }
  `,
})
export class WorkspaceBusinessFormComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/business'];
  private readonly service = inject(WorkspaceBusinessService);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly destroyRef = inject(DestroyRef);
  readonly profile = signal<BusinessProfile | null>(null);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  override form = new FormGroup({
    displayName: new FormControl('', { nonNullable: true, validators: [trimmed(120)] }),
    city: new FormControl('', { nonNullable: true, validators: [trimmed(80)] }),
    address: new FormControl('', { nonNullable: true, validators: [trimmed(400)] }),
    phone: new FormControl('', { nonNullable: true, validators: [trimmed(20, false)] }),
  });
  readonly errors = [{ type: 'required', message: 'این فیلد الزامی است.' },
    { type: 'maxlength', message: 'طول مقدار بیش از حد مجاز است.' }, { type: 'pattern', message: 'مقدار معتبر نیست.' }];
  constructor() { super(inject(MatDialog)); }
  ngOnInit(): void {
    this.busy.set(true);
    this.service.read().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: profile => {
        this.profile.set(profile);
        this.form.reset({ displayName: profile.displayName, city: profile.city, address: profile.address, phone: profile.phone ?? '' });
      },
      error: () => this.error.set('پروفایل کسب‌وکار یا مجوز ویرایش تأیید نشد.'),
    });
  }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  save(): void {
    this.form.markAllAsTouched();
    const profile = this.profile();
    if (!profile || this.form.invalid || !this.form.dirty || this.busy() || this.blocked()) return;
    this.busy.set(true);
    this.isSaving = true;
    this.error.set('');
    const value = this.form.getRawValue();
    this.form.disable({ emitEvent: false });
    // Refresh the existing workspace snapshot so the read-only page and header
    // cannot show pre-save data. Failure after PUT is not automatically retried.
    this.service.update(profile, value).pipe(switchMap(() => this.workspace.load()),
      takeUntilDestroyed(this.destroyRef), finalize(() => {
        this.busy.set(false); this.isSaving = false;
        if (!this.blocked()) this.form.enable({ emitEvent: false });
      })).subscribe({
        next: () => { this.form.markAsPristine(); this.busy.set(false); this.isSaving = false; this.back(); },
        error: err => {
          // A failure in the post-save reload has unknown outcome, even if its status is 400.
          this.blocked.set(true);
          this.error.set(err.status === 409 ? 'پروفایل تغییر کرده است؛ دوباره صفحه را باز کنید.' :
            'نتیجه ذخیره یا مجوز تأیید نشد؛ قبل از تلاش دوباره وضعیت پروفایل را بررسی کنید.');
        },
      });
  }
}
