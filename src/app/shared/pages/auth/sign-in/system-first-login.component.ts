import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { LoadingButtonComponent } from '../../../components/loading-button.component';
import { CustomInputComponent } from '../../../components/input-string.component';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-system-first-login',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, CustomInputComponent, LoadingButtonComponent],
  templateUrl: './system-first-login.component.html',
  styles: `.auth-actions { display: grid; gap: 10px; margin-block-start: 18px; } p { color: var(--bodyColor); line-height: 1.8; } p[role=alert] { color: var(--errorColor); }`,
})
export class SystemFirstLoginComponent {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  readonly closed = output<void>();
  readonly state = signal<'resolve' | 'change' | 'changed'>('resolve');
  readonly busy = signal(false);
  readonly error = signal('');
  private proof: { token: string; expiresAt: number } | null = null;
  readonly resolveForm = new FormGroup({
    userName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    temporaryPassword: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(128)] }),
  });
  readonly changeForm = new FormGroup({
    newPassword: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(15), Validators.maxLength(128), Validators.pattern(/^[^\p{Cc}]+$/u)] }),
    confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  }, { validators: group => group.get('newPassword')?.value === group.get('confirmPassword')?.value ? null : { mismatch: true } });
  readonly passwordErrors = [
    { type: 'required', message: 'رمز جدید الزامی است.' },
    { type: 'minlength', message: 'حداقل ۱۵ نویسه وارد کنید.' },
    { type: 'maxlength', message: 'حداکثر ۱۲۸ نویسه وارد کنید.' },
    { type: 'pattern', message: 'نویسه کنترلی مجاز نیست.' },
  ];

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.proof = null;
      this.resolveForm.reset(undefined, { emitEvent: false });
      this.changeForm.reset(undefined, { emitEvent: false });
    });
  }

  resolve(): void {
    if (this.busy() || this.state() !== 'resolve') return;
    this.resolveForm.markAllAsTouched();
    if (this.resolveForm.invalid) return;
    this.error.set('');
    const input = this.resolveForm.getRawValue();
    this.resolveForm.controls.temporaryPassword.reset();
    this.resolveForm.disable();
    this.busy.set(true);
    this.auth.resolveSystemFirstLogin({ userName: input.userName.trim(), temporaryPassword: input.temporaryPassword })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          this.resolveForm.enable();
          this.busy.set(false);
          const expiresAt = Date.parse(result?.expiresAtUtc ?? '');
          if (result?.status !== 'password_change_required' || typeof result.challenge !== 'string' ||
              !/^[A-F0-9]{64}$/.test(result.challenge) || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
            this.error.set('ورود اولیه تأیید نشد. اطلاعات حساب را بررسی کنید.');
            return;
          }
          this.proof = { token: result.challenge, expiresAt };
          this.resolveForm.reset();
          this.state.set('change');
        },
        error: () => {
          this.resolveForm.enable();
          this.busy.set(false);
          this.error.set('ورود اولیه تأیید نشد. اطلاعات حساب را بررسی کنید.');
        },
      });
  }

  complete(): void {
    if (this.busy() || this.state() !== 'change') return;
    if (!this.proof || this.proof.expiresAt <= Date.now()) {
      this.restart('درخواست تغییر رمز منقضی شده است. دوباره تلاش کنید.');
      return;
    }
    this.changeForm.markAllAsTouched();
    if (this.changeForm.invalid) return;
    const input = { challenge: this.proof.token, newPassword: this.changeForm.controls.newPassword.value };
    this.proof = null;
    this.changeForm.reset();
    this.changeForm.disable();
    this.busy.set(true);
    this.auth.completeSystemFirstLogin(input).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        if (result?.passwordChanged === true && result.requiresRelogin === true) {
          this.changeForm.enable();
          this.busy.set(false);
          this.state.set('changed');
        } else this.restart('تغییر رمز تأیید نشد. با رمز معتبر دوباره وارد شوید.');
      },
      error: () => this.restart('تغییر رمز تأیید نشد. با رمز معتبر دوباره وارد شوید.'),
    });
  }

  close(): void {
    if (this.busy()) return;
    this.restart('');
    this.closed.emit();
  }

  private restart(message: string): void {
    this.proof = null;
    this.resolveForm.reset();
    this.resolveForm.enable();
    this.changeForm.reset();
    this.changeForm.enable();
    this.busy.set(false);
    this.state.set('resolve');
    this.error.set(message);
  }
}
