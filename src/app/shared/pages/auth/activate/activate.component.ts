import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { timeout } from 'rxjs';
import { LoadingButtonComponent } from '../../../components/loading-button.component';
import { CustomInputComponent } from '../../../components/input-string.component';
import { InvitationActivationService } from '../../../services/invitation-activation.service';
import { TenantContextService } from '../../../services/tenant-context.service';
import { CustomizerSettingsService } from '../../../services/customizer-settings.service';

type ActivationState = 'resolving' | 'ready' | 'submitting' | 'activated' | 'invalid' | 'unavailable';

// Mirror the backend minimum rules; the server remains the final authority.
const passwordPolicy: ValidatorFn = (control: AbstractControl) => {
  const value = String(control.value ?? '');
  return /\p{Lu}/u.test(value) && /\p{Ll}/u.test(value) && /\p{Nd}/u.test(value) &&
    /[^\p{L}\p{Nd}]/u.test(value) && !/\p{Cc}/u.test(value) ? null : { passwordPolicy: true };
};

@Component({
  selector: 'app-invitation-activate',
  standalone: true,
  imports: [ReactiveFormsModule, CustomInputComponent, MatButtonModule, MatCardModule,
    MatProgressSpinnerModule, RouterLink, LoadingButtonComponent],
  templateUrl: './activate.component.html',
  styleUrl: './activate.component.scss',
})
export class ActivateComponent implements OnInit {
  private readonly invitation = inject(InvitationActivationService);
  private readonly tenant = inject(TenantContextService);
  private readonly destroyRef = inject(DestroyRef);
  // Instantiate the existing theme service to apply the persisted global theme.
  readonly theme = inject(CustomizerSettingsService);
  private token: string | null = null;
  private tenantSlug: string | null = null;
  readonly tenantName = signal('');
  readonly status = signal<ActivationState>('resolving');
  readonly message = signal('');
  readonly form = new FormGroup({
    password: new FormControl('', { nonNullable: true, validators: [
      Validators.required, Validators.minLength(12), Validators.maxLength(128), passwordPolicy,
    ] }),
    confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  }, { validators: group => group.get('password')?.value === group.get('confirmPassword')?.value
    ? null : { mismatch: true } });

  readonly passwordErrors = [
    { type: 'required', message: 'رمز عبور الزامی است.' },
    { type: 'minlength', message: 'رمز عبور باید حداقل ۱۲ نویسه باشد.' },
    { type: 'maxlength', message: 'رمز عبور حداکثر ۱۲۸ نویسه است.' },
    { type: 'passwordPolicy', message: 'حروف بزرگ و کوچک، عدد و نشانه وارد کنید؛ نویسه کنترلی مجاز نیست.' },
  ];
  readonly confirmationErrors = [{ type: 'required', message: 'تکرار رمز عبور الزامی است.' }];

  ngOnInit(): void {
    this.token = this.invitation.takeCapturedToken();
    this.destroyRef.onDestroy(() => {
      this.token = null;
      this.tenantSlug = null;
      this.form.reset(undefined, { emitEvent: false });
    });
    if (!this.token) {
      this.invalidate();
      return;
    }
    this.resolveHost();
  }

  resolveHost(): void {
    if (!this.token || !['resolving', 'unavailable'].includes(this.status())) return;
    this.status.set('resolving');
    this.message.set('');
    this.tenant.resolveCurrentHost().pipe(timeout(5000), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: context => {
        if (!context?.id || typeof context.slug !== 'string' ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(context.slug)) {
          this.invalidate();
          return;
        }
        this.tenantSlug = context.slug;
        this.tenantName.set(context.name);
        this.status.set('ready');
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && [400, 403, 404].includes(error.status)) {
          this.invalidate();
        } else {
          this.status.set('unavailable');
          this.message.set('در حال حاضر امکان شناسایی فضای کاری وجود ندارد. دوباره تلاش کنید.');
        }
      },
    });
  }

  submit(): void {
    if (this.status() !== 'ready' || !this.token || !this.tenantSlug) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.status.set('submitting');
    this.message.set('');
    const password = this.form.controls.password.value;
    this.form.disable();
    this.invitation.activate({ tenantSlug: this.tenantSlug, token: this.token, password })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.form.reset();
          if (result?.activated !== true) {
            this.invalidate();
            return;
          }
          this.token = null;
          this.tenantSlug = null;
          this.status.set('activated');
        },
        error: (error: unknown) => {
          this.form.reset();
          if (error instanceof HttpErrorResponse && [400, 401, 403, 404].includes(error.status)) {
            this.invalidate();
            return;
          }
          this.form.enable();
          this.status.set('ready');
          // Never display raw server errors, request values or tokens.
          this.message.set(error instanceof HttpErrorResponse && error.status === 429
            ? 'تعداد تلاش‌ها زیاد است. کمی صبر کنید و دوباره تلاش کنید.'
            : 'فعال‌سازی تأیید نشد. در صورت نیاز دوباره تلاش کنید یا وارد حساب شوید.');
        },
      });
  }

  private invalidate(): void {
    this.token = null;
    this.tenantSlug = null;
    this.form.reset();
    this.status.set('invalid');
    this.message.set('دعوت‌نامه معتبر نیست یا منقضی شده است. از مدیر فضای کاری دعوت‌نامه جدید بگیرید.');
  }
}
