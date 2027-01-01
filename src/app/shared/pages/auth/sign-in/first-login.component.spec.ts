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

  beforeEach(async () => {
    response = decision();
    completion = new Subject<FirstLoginCompletion>();
    loginCalls = 0;
    writes = [];
    await TestBed.configureTestingModule({
      imports: [SignInComponent],
      providers: [
        provideRouter([]),
        { provide: BffBrowserSessionService, useValue: { tenantLoginUrl: '/bff/auth/login' } },
        { provide: CustomizerSettingsService, useValue: {
          isDarkTheme: signal(false), isRTLEnabledTheme: signal(true),
        } },
        { provide: ProductConfigurationService, useValue: { config: signal({ displayName: 'Fixture' }), tenantLogo: () => null } },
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
