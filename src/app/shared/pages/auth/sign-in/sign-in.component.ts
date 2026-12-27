import { ProductConfigurationService } from '../../../services/product-configuration.service';
import { Component, DestroyRef, inject, Input, ViewChild } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BffBrowserSessionService } from '../../../services/bff-browser-session.service';
import { readIdentityContinuation } from './identity-continuation';
import { Route, Router, RouterLink } from '@angular/router';
import { ReactiveFormsModule, FormControl, FormGroup, Validators } from '@angular/forms';

import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { environment } from '../../../../../environments/environment';
import { CaptchaComponent } from '../../../components/share-captcha/share-captcha.component';
import { AuthService } from '../../../services/auth.service';
import { CustomInputComponent } from '../../../components/input-string.component';
import { CustomizerSettingsService } from '../../../services/customizer-settings.service';




@Component({
  selector: 'app-sign-in',
  standalone: true,
  providers: [AuthService],
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    CustomInputComponent,
    CaptchaComponent,
    
],
  templateUrl: './sign-in.component.html',
  styleUrl: './sign-in.component.scss',
})
export class SignInComponent {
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
  loginError = '';
  get continuation() { return readIdentityContinuation(this.returnUrl, this.login_context, this.tenant); }
  get workspaceEntry(): boolean { return this.login_context === 'tenant' && !this.returnUrl; }
  get invalidContinuation(): boolean {
    return !!this.returnUrl && !this.continuation && (this.login_context === 'tenant' || this.returnUrl.startsWith('/api/'));
  }
  get entryMessage(): string {
    return this.workspaceStatus === 'forbidden' ? 'این حساب به فضای کاری دسترسی ندارد.' :
      this.workspaceStatus === 'unavailable' ? 'فضای کاری در دسترس نیست. پس از بررسی دوباره تلاش کنید.' : '';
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
  ) {}

  onCaptchaTokenChange(token: string): void {
    this.captchaToken = token;
  }

  GetToken(): void {
    if (this.busy || this.workspaceEntry || this.invalidContinuation) return;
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
          if (result.status === 204) {
            // Full page navigation to the authorization server; not SPA routing.
            this.document.defaultView?.location.assign(continuation.url);
          } else {
            // Never resume an authorization request on a restricted first-login
            // response. The separate challenge-completion UI is future work.
            this.loginError = result.body?.status === 'password_change_required'
              ? 'تغییر رمز اولیه لازم است. این مسیر هنوز آماده نیست؛ با مدیر حساب تماس بگیرید.'
              : 'ورود تأیید نشد.';
            this.resetCaptcha();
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
      // Show invalid account context message.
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
