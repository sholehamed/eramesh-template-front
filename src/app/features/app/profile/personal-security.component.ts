import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { EMPTY, finalize, switchMap } from 'rxjs';
import { BaseFormComponent } from '../../../shared/components/base-form.component';
import { CustomInputComponent } from '../../../shared/components/form-components';
import { ConfirmDialogComponent, PageHeaderComponent } from '../../../shared/components/grid-components';
import { TenantBrowserSession } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { PersonalProfileService } from './personal-profile.service';

@Component({
  selector: 'app-personal-security',
  imports: [PageHeaderComponent, ReactiveFormsModule, CustomInputComponent, MatButtonModule, MatCardModule, MatDialogModule],
  template: `
    <app-page-header />
    @if (error()) { <p role="alert">{{ error() }}</p> }
    @if (busy()) { <p role="status">در حال پردازش...</p> }
    @if (service.context() === session && session && ready()) {
      @if (canChangePassword()) {
        <mat-card class="mb-25 border-radius">
          <mat-card-header><mat-card-title>تغییر رمز عبور</mat-card-title></mat-card-header>
          <mat-card-content>
            <p>پس از تغییر رمز، همه نشست‌ها و توکن‌های قبلی نامعتبر می‌شوند و باید دوباره وارد شوید.</p>
            <form [formGroup]="form" (ngSubmit)="save()">
              <app-custom-input controlName="currentPassword" label="رمز فعلی" type="password" autocomplete="current-password"
                [validationErrors]="currentErrors" />
              <app-custom-input controlName="newPassword" label="رمز جدید" type="password" autocomplete="new-password"
                [validationErrors]="newErrors" />
              <app-custom-input controlName="confirmPassword" label="تکرار رمز جدید" type="password" autocomplete="new-password"
                [validationErrors]="currentErrors" />
              @if (form.hasError('mismatch') && form.controls.confirmPassword.touched) {
                <p role="alert">تکرار رمز با رمز جدید برابر نیست.</p>
              }
              @if (form.hasError('same') && form.controls.newPassword.touched) {
                <p role="alert">رمز جدید باید با رمز فعلی متفاوت باشد.</p>
              }
              <button mat-flat-button type="submit" [disabled]="busy() || blocked() || form.invalid">تغییر رمز و خروج</button>
            </form>
          </mat-card-content>
        </mat-card>
      } @else { <p role="status">تغییر رمز در این نشست قابل انجام نیست.</p> }
      <mat-card class="mb-25 border-radius">
        <mat-card-header><mat-card-title>نشست‌های مرورگر</mat-card-title></mat-card-header>
        <mat-card-content>
          <p>خروج از تمام نشست‌های مرورگر این حساب، شامل این دستگاه. این گزینه رمز عبور یا نشست‌های کلاینت‌های دیگر را تغییر نمی‌دهد.</p>
          <button mat-button color="warn" type="button" [disabled]="busy() || blocked()" (click)="logoutAll()">خروج از همه نشست‌های مرورگر</button>
        </mat-card-content>
      </mat-card>
    }
    @if (blocked()) {
      <button mat-button type="button" [disabled]="busy()" (click)="relogin()">ورود مجدد</button>
    } @else if (!ready()) {
      <button mat-button type="button" [disabled]="busy()" (click)="load()">تلاش دوباره</button>
    }
    <button mat-button type="button" [disabled]="busy()" (click)="back()">بازگشت</button>
  `,
})
export class PersonalSecurityComponent extends BaseFormComponent implements OnInit {
  override backUrl = ['/dashboard/profile'];
  readonly service = inject(PersonalProfileService);
  private readonly workspace = inject(TenantWorkspaceService);
  private readonly destroyRef = inject(DestroyRef);
  protected session: TenantBrowserSession | null = null;
  readonly ready = signal(false);
  readonly canChangePassword = signal(false);
  readonly busy = signal(false);
  readonly blocked = signal(false);
  readonly error = signal('');
  override form = new FormGroup({
    currentPassword: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(128)] }),
    newPassword: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(15), Validators.maxLength(128),
      Validators.pattern(/^(?=.*\S)[^\p{Cc}]+$/u)] }),
    confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(128)] }),
  }, { validators: group => {
    const old = group.get('currentPassword')?.value, next = group.get('newPassword')?.value;
    return next && next === old ? { same: true } :
      next !== group.get('confirmPassword')?.value ? { mismatch: true } : null;
  } });
  readonly currentErrors = [{ type: 'required', message: 'این فیلد الزامی است.' }, { type: 'maxlength', message: 'حداکثر ۱۲۸ نویسه.' }];
  readonly newErrors = [...this.currentErrors, { type: 'minlength', message: 'حداقل ۱۵ نویسه.' },
    { type: 'pattern', message: 'رمز معتبر نیست.' }];

  constructor() {
    super(inject(MatDialog));
    this.destroyRef.onDestroy(() => this.form.reset());
    effect(() => {
      const current = this.service.context();
      if (this.session && current !== this.session) {
        this.form.reset(); this.ready.set(false); this.canChangePassword.set(false); this.blocked.set(true);
        this.error.set('نشست کاربری تغییر کرده است.');
      }
    });
  }
  ngOnInit(): void { this.load(); }
  override canDeactivate() { return this.busy() ? false : super.canDeactivate(); }
  load(): void {
    if (this.busy() || this.blocked()) return;
    this.error.set(''); this.ready.set(false); this.canChangePassword.set(false);
    const session = this.session = this.service.context();
    if (!session) { this.error.set('نشست کاربری تأیید نشد.'); this.blocked.set(true); return; }
    this.busy.set(true);
    this.service.read(session).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: profile => { this.ready.set(true); this.canChangePassword.set(profile.canEdit); },
      error: err => {
        if (err.status === 401 || err.status === 403) this.blocked.set(true);
        this.error.set('دریافت وضعیت امنیت حساب ناموفق بود.');
      },
    });
  }
  save(): void {
    const session = this.session;
    this.form.markAllAsTouched();
    if (!session || this.service.context() !== session || !this.canChangePassword() ||
        this.busy() || this.blocked() || this.form.invalid) return;
    const { currentPassword, newPassword } = this.form.getRawValue();
    this.form.reset(); this.form.disable({ emitEvent: false });
    this.busy.set(true); this.isSaving = true; this.error.set('');
    this.service.changePassword(session, currentPassword, newPassword).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.finish()),
    ).subscribe({
      next: () => this.endSession('password-changed'),
      error: err => {
        if (err.status === 400) this.error.set('رمز فعلی یا شرایط رمز جدید معتبر نیست.');
        else if (err.status === 429) this.error.set('تعداد تلاش‌ها بیش از حد مجاز است. چند دقیقه بعد دوباره تلاش کنید.');
        else {
          this.blocked.set(true);
          this.error.set('نتیجه تغییر رمز تأیید نشد. پیش از تلاش مجدد، دوباره وارد شوید.');
        }
      },
    });
  }
  logoutAll(): void {
    const session = this.session;
    if (!session || this.service.context() !== session || !this.ready() || this.busy() || this.blocked()) return;
    this.form.reset(); this.form.disable({ emitEvent: false });
    this.busy.set(true); this.error.set('');
    this.dialog.open(ConfirmDialogComponent, { data: {
      title: 'خروج از همه نشست‌های مرورگر',
      message: 'این دستگاه و سایر نشست‌های مرورگر این حساب از سامانه خارج می‌شوند. ادامه می‌دهید؟',
      acceptLabel: 'خروج', cancelLabel: 'انصراف',
    } }).afterClosed().pipe(
      switchMap(ok => ok === true ? this.service.logoutAll(session) : EMPTY),
      takeUntilDestroyed(this.destroyRef), finalize(() => this.finish()),
    ).subscribe({
      next: () => this.endSession('browser-sessions-closed'),
      error: err => {
        if (err.status === 401 || err.status === 403) this.blocked.set(true);
        this.error.set('خروج از همه نشست‌ها تأیید نشد. دوباره تلاش کنید یا وارد شوید.');
      },
    });
  }
  private finish(): void {
    this.busy.set(false); this.isSaving = false;
    if (!this.blocked()) this.form.enable({ emitEvent: false });
  }
  private endSession(status?: string): void {
    this.form.reset(); this.blocked.set(true); this.ready.set(false);
    this.busy.set(false); this.isSaving = false;
    // Do not call authenticated logout after a password rotation: the old
    // session is already rejected by the server's live stamp check.
    if (this.service.context() === this.session) this.workspace.clear();
    void this.router.navigate(['/auth/login'], { replaceUrl: true, queryParams: status ? { workspaceStatus: status } : {} });
  }
  relogin(): void { this.endSession(); }
}
