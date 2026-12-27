import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, Subject, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { ActivateComponent } from './activate.component';
import { InvitationActivationService, InvitationActivationRequest } from '../../../services/invitation-activation.service';
import { TenantContextService } from '../../../services/tenant-context.service';
import { CustomizerSettingsService } from '../../../services/customizer-settings.service';

describe('ActivateComponent', () => {
  const token = 'B'.repeat(64);
  const password = 'Fixture-Password1!';
  let captured: string | null;
  let requests: InvitationActivationRequest[];
  let response: Observable<{ activated: boolean }>;
  let resolve: () => Observable<unknown>;
  let fixture: ComponentFixture<ActivateComponent>;

  beforeEach(async () => {
    captured = token;
    requests = [];
    response = of({ activated: true });
    resolve = () => of({ id: 'fixture-id', slug: 'fixture', name: 'Fixture' });
    await TestBed.configureTestingModule({
      imports: [ActivateComponent],
      providers: [
        provideRouter([]),
        { provide: InvitationActivationService, useValue: {
          takeCapturedToken: () => { const result = captured; captured = null; return result; },
          activate: (request: InvitationActivationRequest) => { requests.push(request); return response; },
        } },
        { provide: TenantContextService, useValue: { resolveCurrentHost: () => resolve() } },
        { provide: CustomizerSettingsService, useValue: {
          isDarkTheme: signal(false), isRTLEnabledTheme: signal(true),
        } },
      ],
    }).compileComponents();
  });

  function create(): ActivateComponent {
    fixture = TestBed.createComponent(ActivateComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('uses shared password controls and refuses missing or mismatched values', () => {
    const component = create();
    expect(component.status()).toBe('ready');
    expect(fixture.nativeElement.querySelectorAll('app-custom-input').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('input[autocomplete="new-password"]').length).toBe(2);
    component.form.setValue({ password: 'short', confirmPassword: 'short' });
    component.submit();
    component.form.setValue({ password, confirmPassword: 'Mismatch-1A!' });
    component.submit();
    expect(requests.length).toBe(0);
  });

  it('submits only once, clears credentials and waits for actual server success', () => {
    const pending = new Subject<{ activated: boolean }>();
    response = pending;
    const component = create();
    component.form.setValue({ password, confirmPassword: password });
    component.submit();
    component.submit();
    expect(component.status()).toBe('submitting');
    expect(requests).toEqual([{ tenantSlug: 'fixture', token, password }]);
    pending.next({ activated: true });
    pending.complete();
    expect(component.status()).toBe('activated');
    expect(component.form.controls.password.value).toBe('');
    expect(component.form.controls.confirmPassword.value).toBe('');
  });

  it('does not expose raw API errors or allow reuse of an invalid token', () => {
    response = throwError(() => new HttpErrorResponse({ status: 400, error: 'private fixture error' }));
    const component = create();
    component.form.setValue({ password, confirmPassword: password });
    component.submit();
    expect(component.status()).toBe('invalid');
    expect(component.message()).not.toContain('private fixture error');
    expect(component.form.controls.password.value).toBe('');
    component.submit();
    expect(requests.length).toBe(1);
  });

  it('fails closed without a captured token or resolved host', () => {
    captured = null;
    const component = create();
    expect(component.status()).toBe('invalid');
    component.submit();
    expect(requests.length).toBe(0);
  });

  it('does not accept an unknown tenant host', () => {
    resolve = () => throwError(() => new HttpErrorResponse({ status: 404 }));
    const component = create();
    expect(component.status()).toBe('invalid');
    component.submit();
    expect(requests.length).toBe(0);
  });

  it('clears entered passwords on a rate limit and permits deliberate retry only', () => {
    response = throwError(() => new HttpErrorResponse({ status: 429 }));
    const component = create();
    component.form.setValue({ password, confirmPassword: password });
    component.submit();
    expect(component.status()).toBe('ready');
    expect(component.form.controls.password.value).toBe('');
    expect(requests.length).toBe(1);
    component.submit();
    expect(requests.length).toBe(1);
  });
});
