import { HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { SignInComponent } from './sign-in.component';
import { AuthService, FirstLoginCompletion, InteractiveLoginResponse } from '../../../services/auth.service';
import { BffBrowserSessionService } from '../../../services/bff-browser-session.service';
import { CustomizerSettingsService } from '../../../services/customizer-settings.service';
import { ProductConfigurationService } from '../../../services/product-configuration.service';

describe('restricted Tenant first login', () => {
  const challenge = 'A'.repeat(64);
  const temporary = 'Fixture-Temporary-Password';
  const permanent = 'New-Fixture-Password-123';
  const continuation = '/api/connect/authorize?response_type=code&login_context=tenant&tenant=fixture';
  const decision = () => ({ status: 'password_change_required', challenge,
    expiresAtUtc: new Date(Date.now() + 60_000).toISOString() });
  let response: InteractiveLoginResponse;
  let completion: Subject<FirstLoginCompletion>;
  let loginCalls: number;
  let writes: { tenantSlug: string; challenge: string; newPassword: string }[];
  let fixture: ComponentFixture<SignInComponent>;
  const startTenantLogin = vi.fn();

  beforeEach(async () => {
    startTenantLogin.mockClear();
    response = decision();
    completion = new Subject<FirstLoginCompletion>();
    loginCalls = 0;
    writes = [];
    await TestBed.configureTestingModule({
      imports: [SignInComponent],
      providers: [
        provideRouter([]),
        { provide: BffBrowserSessionService, useValue: { tenantLoginUrl: '/bff/auth/login', startTenantLogin } },
        { provide: CustomizerSettingsService, useValue: {
          isDarkTheme: signal(false), isRTLEnabledTheme: signal(true),
        } },
        { provide: ProductConfigurationService, useValue: { config: signal({ displayName: 'Fixture' }), tenantLogo: () => null, logoFor: () => null } },
      ],
    }).overrideComponent(SignInComponent, { set: { providers: [
      { provide: AuthService, useValue: {
        interactiveLogin: () => { loginCalls++; return of(new HttpResponse({ status: 200, body: response })); },
        completeInteractiveFirstLogin: (input: typeof writes[number]) => { writes.push(input); return completion; },
      } },
    ] } }).compileComponents();
    fixture = TestBed.createComponent(SignInComponent);
  });

  function enter(): SignInComponent {
    const component = fixture.componentInstance;
    component.login_context = 'tenant';
    component.tenant = 'fixture';
    component.returnUrl = continuation;
    component.loginForm.setValue({ username: 'fixture', password: temporary, captchaCode: 'test' });
    component.onCaptchaTokenChange('fixture-captcha');
    component.GetToken();
    return component;
  }

  it('starts the fixed BFF login once from the ordinary workspace entry', () => {
    const component = fixture.componentInstance;
    component.ngOnChanges();
    component.ngOnInit();
    component.ngOnChanges();
    expect(startTenantLogin).toHaveBeenCalledTimes(1);
    expect(component.entryStarted()).toBe(true);
    expect(loginCalls).toBe(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-captcha')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/bff/auth/login"]')).toBeTruthy();
  });

  it('does not automatically retry after workspace errors or accept an arbitrary continuation', () => {
    const component = fixture.componentInstance;
    for (const status of ['login-required', 'forbidden', 'unavailable', 'password-changed', 'browser-sessions-closed', 'signed-out']) {
      component.workspaceStatus = status;
      component.ngOnChanges();
      expect(startTenantLogin).not.toHaveBeenCalled();
    }
    component.workspaceStatus = undefined;
    component.returnUrl = '//example.invalid';
    component.ngOnChanges();
    expect(component.invalidContinuation).toBe(true);
    expect(startTenantLogin).not.toHaveBeenCalled();
  });

  it('never restarts BFF on the identity form or on system login', () => {
    const component = fixture.componentInstance;
    component.returnUrl = continuation;
    component.tenant = 'fixture';
    component.ngOnChanges();
    expect(component.continuation).not.toBeNull();
    component.returnUrl = undefined;
    component.login_context = 'system';
    component.ngOnChanges();
    expect(startTenantLogin).not.toHaveBeenCalled();
  });

  it('uses shared password controls and waits for a new ordinary login after completion', () => {
    const component = enter();
    expect(component.firstLoginState()).toBe('change');
    expect(component.loginForm.controls.password.value).toBe('');
    expect(component.captchaToken).toBe('');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-custom-input').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('input[autocomplete="new-password"]').length).toBe(2);
    component.changeForm.setValue({ newPassword: 'short', confirmPassword: 'short' });
    component.completeFirstLogin();
    component.changeForm.setValue({ newPassword: permanent, confirmPassword: 'different' });
    component.completeFirstLogin();
    expect(writes.length).toBe(0);
    component.changeForm.setValue({ newPassword: permanent, confirmPassword: permanent });
    component.completeFirstLogin();
    component.completeFirstLogin();
    expect(writes).toEqual([{ tenantSlug: 'fixture', challenge, newPassword: permanent }]);
    expect(component.changeBusy()).toBe(true);
    completion.next({ passwordChanged: true, requiresRelogin: true });
    completion.complete();
    expect(component.firstLoginState()).toBe('changed');
    expect(component.changeForm.controls.newPassword.value).toBe('');
    expect(loginCalls).toBe(1);
    component.restartFirstLogin();
    expect(component.firstLoginState()).toBe('login');
    expect(component.captchaToken).toBe('');
    expect(component.loginForm.controls.password.value).toBe('');
  });

  it('rejects malformed or expired proofs', () => {
    response = { ...decision(), challenge: 'bad' };
    const component = enter();
    expect(component.firstLoginState()).toBe('login');
    expect(writes.length).toBe(0);
    response = { ...decision(), expiresAtUtc: new Date(Date.now() - 1).toISOString() };
    enter();
    expect(component.firstLoginState()).toBe('login');
    expect(writes.length).toBe(0);
  });

  it('never retries an uncertain response and discards the proof', () => {
    const component = enter();
    component.changeForm.setValue({ newPassword: permanent, confirmPassword: permanent });
    component.completeFirstLogin();
    completion.error(new Error('fixture error'));
    expect(component.firstLoginState()).toBe('login');
    expect(component.changeForm.controls.newPassword.value).toBe('');
    expect(component.loginError).not.toContain(challenge);
    component.completeFirstLogin();
    expect(writes.length).toBe(1);
  });

  it('refuses another tenant or a different continuation before the mutation', () => {
    const component = enter();
    component.returnUrl = continuation.replace('tenant=fixture', 'tenant=another');
    component.tenant = 'another';
    component.changeForm.setValue({ newPassword: permanent, confirmPassword: permanent });
    component.completeFirstLogin();
    expect(writes.length).toBe(0);
    expect(component.firstLoginState()).toBe('login');
  });
});
