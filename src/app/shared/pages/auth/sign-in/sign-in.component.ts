import { ProductConfigurationService } from '../../../services/product-configuration.service';
import { Component, DestroyRef, inject, Input, OnChanges, OnInit, signal, ViewChild } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BffBrowserSessionService } from '../../../services/bff-browser-session.service';
import { readIdentityContinuation } from './identity-continuation';
import { Router } from '@angular/router';
import { ReactiveFormsModule, FormControl, FormGroup, Validators } from '@angular/forms';

import { MatButtonModule } from '@angular/material/button';
import { environment } from '../../../../../environments/environment';
import { CaptchaComponent } from '../../../components/share-captcha/share-captcha.component';
import { AuthService, InteractiveLoginResponse } from '../../../services/auth.service';
import { SystemFirstLoginComponent } from './system-first-login.component';
import { LoadingButtonComponent } from '../../../components/loading-button.component';
import { CustomInputComponent } from '../../../components/input-string.component';
import { CustomizerSettingsService } from '../../../services/customizer-settings.service';




@Component({
  selector: 'app-sign-in',
  standalone: true,
  providers: [AuthService],
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    LoadingButtonComponent,
    CustomInputComponent,
    CaptchaComponent,
    SystemFirstLoginComponent,
    
],
  templateUrl: './sign-in.component.html',
  styleUrl: './sign-in.component.scss',
})
export class SignInComponent implements OnChanges, OnInit {
  @ViewChild(CaptchaComponent) captchaComponent?: CaptchaComponent;
@Input()login_context:string='tenant'
@Input() returnUrl?:string
@Input() tenant?:string
@Input() workspaceStatus?:string
router:Router=inject(Router)
  readonly product = inject(ProductConfigurationService);
  ApiUrl = environment.apiUrl;

  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly bff = inject(BffBrowserSessionService);
  busy = false;
  readonly entryStarted = signal(false);
  readonly requiredUser = [{ type: 'required', message: 'نام کاربری الزامی است.' }];
  readonly requiredPassword = [{ type: 'required', message: 'رمز عبور الزامی است.' }];
  get logo(): string | null {
    return (this.login_context === 'tenant' ? this.product.tenantLogo() : null)
      ?? this.product.logoFor(this.themeService.isDarkTheme());
  }
  get pageTitle(): string {
    if (this.systemFirstLoginOpen() || this.firstLoginState() === 'change') return 'فعال‌سازی حساب کاربری';
    if (this.firstLoginState() === 'changed') return 'رمز عبور تغییر کرد';
    return this.login_context === 'system' ? 'ورود به مدیریت سیستم' : 'ورود به فضای کاری';
  }
  // An explicit workspace error is a retry boundary, including the 401 from
  // a completed callback whose workspace read failed. Never auto-loop there.
  private tryStartWorkspaceEntry(): void {
    if (!this.workspaceEntry) { this.entryStarted.set(false); return; }
    if (this.workspaceStatus || this.entryStarted()) return;
    this.entryStarted.set(true);
    this.bff.startTenantLogin();
  }
  ngOnInit(): void { this.tryStartWorkspaceEntry(); }
  readonly systemFirstLoginOpen = signal(false);
  get canOpenSystemFirstLogin(): boolean { return this.login_context === 'system' && !this.returnUrl; }
  openSystemFirstLogin(): void {
    if (!this.canOpenSystemFirstLogin || this.busy) return;
    this.closeSystemFirstLogin();
    this.systemFirstLoginOpen.set(true);
  }
  closeSystemFirstLogin(): void {
    this.systemFirstLoginOpen.set(false);
    this.loginForm.reset();
    this.captchaToken = '';
    this.submitted = false;
    this.loginError = '';
  }
  readonly firstLoginState = signal<'login' | 'change' | 'changed'>('login');
  readonly changeBusy = signal(false);
  private restrictedChallenge: { token: string; tenantSlug: string; continuationUrl: string; expiresAt: number } | null = null;
  readonly changeForm = new FormGroup({
    newPassword: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(15), Validators.maxLength(128), Validators.pattern(/^[^\p{Cc}]+$/u)] }),
    confirmPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  }, { validators: group => group.get('newPassword')?.value === group.get('confirmPassword')?.value ? null : { mismatch: true } });
  readonly newPasswordErrors = [
    { type: 'required', message: 'رمز جدید الزامی است.' },
    { type: 'minlength', message: 'حداقل ۱۵ نویسه وارد کنید.' },
    { type: 'maxlength', message: 'حداکثر ۱۲۸ نویسه وارد کنید.' },
    { type: 'pattern', message: 'نویسه کنترلی مجاز نیست.' },
  ];
  loginError = '';
  get continuation() { return readIdentityContinuation(this.returnUrl, this.login_context, this.tenant); }
  get workspaceEntry(): boolean { return this.login_context === 'tenant' && !this.returnUrl; }
  get invalidContinuation(): boolean {
    return !!this.returnUrl && !this.continuation && (this.login_context === 'tenant' || this.returnUrl.startsWith('/api/'));
  }
  get entryMessage(): string {
    return this.workspaceStatus === 'signed-out' ? 'از فضای کاری خارج شدید.' :
      this.workspaceStatus === 'password-changed' ? 'رمز عبور تغییر کرد. با رمز جدید وارد شوید.' :
      this.workspaceStatus === 'browser-sessions-closed' ? 'نشست‌های مرورگر بسته شدند. برای ادامه وارد شوید.' :
      this.workspaceStatus === 'login-required' ? 'برای ادامه به فضای کاری، دوباره وارد شوید.' :
      this.workspaceStatus === 'forbidden' ? 'این حساب به فضای کاری دسترسی ندارد.' :
      this.workspaceStatus === 'unavailable' ? 'فضای کاری در دسترس نیست. پس از بررسی دوباره تلاش کنید.' : this.workspaceStatus ? 'برای ادامه دوباره وارد شوید.' : '';
  }
  submitted = false;
  captchaToken = '';

  loginForm = new FormGroup({
    username: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    captchaCode: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });
private getRedirectUrl(): string {
  const context = this.login_context;

  const fallback = context === 'system'
    ? '/system/dashboard'
    : '/dashboard';

  const returnUrl =
    this.returnUrl;

  if (
    !returnUrl ||
    !returnUrl.startsWith('/') ||
    returnUrl.startsWith('//') ||
    returnUrl.includes('\\') ||
    returnUrl.includes('..')
  ) {
    return fallback;
  }

  try {
    const tree = this.router.parseUrl(returnUrl);

    const segments =
      tree.root.children['primary']
        ?.segments.map(x => x.path) ?? [];

    const allowed = context === 'system'
      ? segments[0] === 'system' &&
        segments[1] !== 'auth'
      : segments.length > 0 &&
        segments[0] !== 'system' &&
        segments[0] !== 'auth';

    return allowed ? returnUrl : fallback;
  } catch {
    return fallback;
  }
}
  private resetCaptcha(): void {
    this.loginForm.controls.captchaCode.reset();
    this.captchaToken = '';
    this.captchaComponent?.reload();
  }
  constructor(
    public themeService: CustomizerSettingsService,
    private authService: AuthService,
  ) {
    this.destroyRef.onDestroy(() => {
      this.restrictedChallenge = null;
      this.changeForm.reset(undefined, { emitEvent: false });
      this.loginForm.reset(undefined, { emitEvent: false });
      this.captchaToken = '';
    });
  }

  ngOnChanges(): void {
    this.tryStartWorkspaceEntry();
    if (this.systemFirstLoginOpen() && !this.canOpenSystemFirstLogin) this.closeSystemFirstLogin();
    if (this.restrictedChallenge && this.continuation?.url !== this.restrictedChallenge.continuationUrl) {
      this.restartFirstLogin('درخواست ورود تغییر کرده است. دوباره وارد شوید.');
    }
  }

  private acceptRestrictedChallenge(body: InteractiveLoginResponse | null, continuationUrl: string): boolean {
    const continuation = this.continuation;
    if (continuation?.context !== 'tenant' || !continuation.tenant ||
        continuation.url !== continuationUrl || body?.status !== 'password_change_required' ||
        typeof body.challenge !== 'string' || !/^[A-F0-9]{64}$/.test(body.challenge) ||
        typeof body.expiresAtUtc !== 'string') return false;
    const expiresAt = Date.parse(body.expiresAtUtc);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
    this.restrictedChallenge = {
      token: body.challenge, tenantSlug: continuation.tenant, continuationUrl, expiresAt,
    };
    this.captchaToken = '';
    this.loginForm.controls.captchaCode.reset();
    this.changeForm.reset();
    this.firstLoginState.set('change');
    return true;
  }

  completeFirstLogin(): void {
    if (this.firstLoginState() !== 'change' || this.changeBusy()) return;
    const proof = this.restrictedChallenge;
    if (!proof || proof.expiresAt <= Date.now() ||
        this.continuation?.url !== proof.continuationUrl ||
        this.continuation?.tenant !== proof.tenantSlug || this.continuation?.context !== 'tenant') {
      this.restartFirstLogin('درخواست تغییر رمز منقضی یا نامعتبر است؛ دوباره وارد شوید.');
      return;
    }
    this.changeForm.markAllAsTouched();
    if (this.changeForm.invalid) return;
    this.changeBusy.set(true);
    const newPassword = this.changeForm.controls.newPassword.value;
    this.changeForm.disable();
    this.authService.completeInteractiveFirstLogin({
      tenantSlug: proof.tenantSlug, challenge: proof.token, newPassword,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        if (this.restrictedChallenge !== proof) return;
        this.clearRestrictedChallenge();
        if (result?.passwordChanged === true && result.requiresRelogin === true &&
            this.continuation?.url === proof.continuationUrl) {
          this.firstLoginState.set('changed');
        } else {
          this.restartFirstLogin('تغییر رمز تأیید نشد. برای ادامه دوباره وارد شوید.');
        }
      },
      error: () => {
        if (this.restrictedChallenge !== proof) return;
        // A failed/ambiguous completion might already have consumed the proof.
        // Never retry it automatically or navigate to the authorize endpoint.
        this.restartFirstLogin('تغییر رمز تأیید نشد. با رمز معتبر دوباره وارد شوید؛ در صورت نیاز با مدیر تماس بگیرید.');
      },
    });
  }

  private clearRestrictedChallenge(): void {
    this.restrictedChallenge = null;
    this.changeForm.reset();
    this.changeForm.enable();
    this.changeBusy.set(false);
  }

  restartFirstLogin(message = ''): void {
    if (this.changeBusy() && !message) return;
    this.clearRestrictedChallenge();
    this.loginForm.controls.password.reset();
    this.loginForm.controls.captchaCode.reset();
    this.captchaToken = '';
    this.submitted = false;
    this.loginError = message;
    this.firstLoginState.set('login');
    // Recreating the existing CAPTCHA component obtains a fresh proof.
  }

  onCaptchaTokenChange(token: string): void {
    this.captchaToken = token;
  }

  GetToken(): void {
    if (this.busy || this.systemFirstLoginOpen() || this.firstLoginState() !== 'login' || this.workspaceEntry || this.invalidContinuation) return;
    this.loginError = '';
    this.submitted = true;
    this.loginForm.markAllAsTouched();

    if (this.loginForm.invalid || !this.captchaToken) {
      return;
    }

    const username = this.loginForm.controls.username.value;
    const password = this.loginForm.controls.password.value;
    const captchaCode = this.loginForm.controls.captchaCode.value;

    const continuation = this.continuation;
    if (continuation) {
      this.busy = true;
      this.authService.interactiveLogin({
        username, password, captchaId: this.captchaToken, captchaCode,
        loginContext: continuation.context, tenant: continuation.tenant,
      }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: result => {
          this.busy = false;
          this.loginForm.controls.password.reset();
          if (result.status === 204 && this.continuation?.url === continuation.url) {
            // Full page navigation to the authorization server; not SPA routing.
            this.document.defaultView?.location.assign(continuation.url);
          } else {
            if (result.status !== 200 || !this.acceptRestrictedChallenge(result.body, continuation.url)) {
              this.loginError = 'ورود تأیید نشد. اطلاعات حساب را بررسی کنید.';
              this.resetCaptcha();
            }
          }
        },
        error: () => {
          this.busy = false;
          this.loginForm.controls.password.reset();
          this.loginError = 'ورود تأیید نشد. اطلاعات و کد امنیتی را بررسی کنید.';
          this.resetCaptcha();
        },
      });
      return;
    }

    // Existing System legacy login is not changed to a cookie flow here.
    this.busy = true;
    this.authService.login(
      username,
      password,
      captchaCode,
      this.captchaToken,this.login_context
    ).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
  next: user => {
    this.busy = false;

    if (user.account_type !== this.login_context) {
      this.authService.logout();
      this.loginError = 'این حساب اجازه ورود به این بخش را ندارد.';
      this.resetCaptcha();
      return;
    }

    void this.router.navigateByUrl(
      this.getRedirectUrl(),
      { replaceUrl: true }
    );
  },

  error: () => {
    this.busy = false;
    this.loginError = 'ورود تأیید نشد.';
    this.resetCaptcha();
  }
});
  }
}
