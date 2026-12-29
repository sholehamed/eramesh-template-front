import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { finalize, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { AvatarUploadComponent } from '../../../shared/components/avatar-upload/avatar-upload.component';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { PageHeaderComponent } from '../../../shared/components/grid-components';
import { TenantBrowserSession } from '../../../shared/services/bff-browser-session.service';
import { PersonalProfile, PersonalProfileService } from './personal-profile.service';

@Component({
  selector: 'app-personal-profile',
  imports: [PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, MatButtonModule, MatCardModule, RouterLink, AvatarUploadComponent],
  template: `
    <app-page-header />
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (notice()) { <p role="status">{{ notice() }}</p> }
    @if (busy()) { <p role="status">در حال پردازش...</p> }
    @if (service.context() === session && profile(); as current) {
      <mat-card class="mb-25 border-radius">
        <mat-card-header><mat-card-title>اطلاعات شخصی</mat-card-title></mat-card-header>
        <mat-card-content>
          <app-avatar-upload #avatar label="تصویر پروفایل" [selfPreview]="previewAvatar"
            [selfVersion]="current.version" [externalBusy]="busy()"
            [editable]="current.canEdit && !blocked() && !busy() && !form.dirty"
            (selfFile)="uploadAvatar($event)" />
          @if (current.canEdit) {
            <button mat-button type="button" [disabled]="busy() || blocked() || form.dirty" (click)="avatar.openFilePicker()">تغییر تصویر</button>
            <p>JPG، PNG یا WebP؛ حداکثر ۲ مگابایت.</p>
          }
          <p>نام کاربری: <bdi>{{ current.userName }}</bdi></p>
          <p>ایمیل: <bdi>{{ current.email || 'ثبت نشده' }}</bdi></p>
          @if (current.canEdit) {
            <form [formGroup]="form" (ngSubmit)="save()">
              <div class="row">
                <app-custom-input class="col-md-6" controlName="firstName" label="نام" [validationErrors]="errors" />
                <app-custom-input class="col-md-6" controlName="lastName" label="نام خانوادگی" [validationErrors]="errors" />
              </div>
              <button mat-flat-button type="submit" [disabled]="busy() || blocked() || form.invalid || !form.dirty">ذخیره تغییرات</button>
            </form>
          } @else {
            <p>نام: {{ current.firstName || '—' }} {{ current.lastName || '' }}</p>
            <p role="status">ویرایش اطلاعات در این نشست در دسترس نیست.</p>
          }
          <button mat-button type="button" [disabled]="busy() || (form.dirty && !blocked())" (click)="load()">به‌روزرسانی</button>
          <a mat-button routerLink="/dashboard/profile/security" [disabled]="busy()">امنیت حساب</a>
          <button mat-button type="button" [disabled]="busy()" (click)="back()">بازگشت</button>
        </mat-card-content>
      </mat-card>
    } @else {
      <button mat-button type="button" [disabled]="busy()" (click)="load()">تلاش دوباره</button>
      <button mat-button type="button" [disabled]="busy()" (click)="back()">بازگشت</button>
    }
  `,
})
export class PersonalProfileComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard'];
  readonly service = inject(PersonalProfileService);
  private readonly destroyRef = inject(DestroyRef);
  protected session: TenantBrowserSession | null = null;
  readonly profile = signal<PersonalProfile | null>(null);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  override form = new FormGroup({
    firstName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    lastName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80), Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
  });
  readonly errors = [{ type: 'required', message: 'این فیلد الزامی است.' }, { type: 'pattern', message: 'مقدار معتبر نیست.' },
    { type: 'maxlength', message: 'حداکثر ۸۰ کاراکتر.' }];

  constructor() {
    super(inject(MatDialog));
    effect(() => {
      const current = this.service.context();
      if (this.session && current !== this.session) {
        this.profile.set(null); this.form.reset(); this.blocked.set(true);
        this.notice.set(''); this.error.set('نشست کاربری تغییر کرده است. اطلاعات را دوباره دریافت کنید.');
      }
    });
  }
  ngOnInit(): void { this.load(); }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  load(): void {
    if (this.busy() || (this.form.dirty && !this.blocked())) return;
    this.profile.set(null); this.error.set(''); this.notice.set(''); this.blocked.set(false);
    this.form.reset();
    const session = this.session = this.service.context();
    if (!session) { this.error.set('نشست کاربری تأیید نشد.'); return; }
    this.busy.set(true);
    this.service.read(session).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: row => this.apply(row),
      error: () => this.error.set('دریافت اطلاعات شخصی ناموفق بود.'),
    });
  }
  private apply(row: PersonalProfile): void {
    this.profile.set(row);
    this.form.reset({ firstName: row.firstName ?? '', lastName: row.lastName ?? '' });
    if (row.canEdit) this.form.enable({ emitEvent: false });
    else this.form.disable({ emitEvent: false });
  }
  readonly previewAvatar = () => {
    const session = this.session;
    return session && this.service.context() === session
      ? this.service.previewAvatar(session)
      : throwError(() => new HttpErrorResponse({ status: 403 }));
  };

  uploadAvatar(file: File): void {
    const session = this.session, profile = this.profile();
    if (!session || this.service.context() !== session || !profile?.canEdit ||
        this.busy() || this.blocked() || this.form.dirty) return;
    this.busy.set(true); this.isSaving = true; this.error.set(''); this.notice.set('');
    this.form.disable({ emitEvent: false });
    this.service.replaceAvatar(session, profile, file).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.busy.set(false); this.isSaving = false;
      if (!this.blocked() && this.profile()?.canEdit) this.form.enable({ emitEvent: false });
    })).subscribe({
      next: row => { this.apply(row); this.notice.set('تصویر پروفایل ذخیره شد.'); },
      error: err => {
        if (this.service.context() !== session) return;
        if (![400, 408, 413, 415, 429].includes(err.status)) this.blocked.set(true);
        if (err.status === 401 || err.status === 403) { this.profile.set(null); this.form.reset(); }
        this.error.set(err.status === 413 ? 'حجم تصویر نباید از ۲ مگابایت بیشتر باشد.' :
          err.status === 415 || err.status === 400 ? 'تصویر معتبر نیست؛ JPG، PNG یا WebP انتخاب کنید.' :
          err.status === 408 ? 'مهلت بارگذاری به پایان رسید.' :
          err.status === 429 ? 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.' :
          err.status === 409 && err.error?.code === 'avatar_capacity' ? 'ظرفیت موقت تصاویر تکمیل شده است. بعداً تلاش کنید.' :
          err.status === 409 ? 'اطلاعات تغییر کرده است. قبل از تلاش دوباره، به‌روزرسانی کنید.' :
          'نتیجه بارگذاری یا مجوز تأیید نشد. اطلاعات را دوباره دریافت کنید.');
      },
    });
  }

  save(): void {
    const session = this.session, profile = this.profile();
    this.form.markAllAsTouched();
    if (!session || this.service.context() !== session || !profile?.canEdit ||
        this.form.invalid || !this.form.dirty || this.busy() || this.blocked()) return;
    const value = this.form.getRawValue();
    this.busy.set(true); this.isSaving = true; this.error.set(''); this.notice.set('');
    this.form.disable({ emitEvent: false });
    this.service.update(session, profile, value).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.busy.set(false); this.isSaving = false;
      if (!this.blocked() && this.profile()?.canEdit) this.form.enable({ emitEvent: false });
    })).subscribe({
      next: row => { this.apply(row); this.notice.set('اطلاعات شخصی ذخیره شد.'); },
      error: err => {
        if (err.status !== 400) this.blocked.set(true);
        if (err.status === 401 || err.status === 403) { this.profile.set(null); this.form.reset(); }
        this.error.set(err.status === 400 ? 'مقادیر فرم معتبر نیستند.' :
          err.status === 409 ? 'اطلاعات تغییر کرده است. قبل از ذخیره مجدد، به‌روزرسانی کنید.' :
          'نتیجه ذخیره یا مجوز تأیید نشد. اطلاعات را دوباره دریافت کنید.');
      },
    });
  }
}
