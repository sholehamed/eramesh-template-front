import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { InvitationActivationService } from './invitation-activation.service';
import { TenantContextService } from './tenant-context.service';

describe('InvitationActivationService', () => {
  const token = 'A'.repeat(64);
  let originalUrl: string;
  let originalState: unknown;

  beforeEach(() => {
    originalUrl = location.pathname + location.search + location.hash;
    originalState = history.state;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    history.replaceState(originalState, '', originalUrl);
  });

  it('removes the activation fragment and consumes it once in memory', () => {
    history.replaceState(null, '', '/auth/activate#token=' + token);
    const service = TestBed.inject(InvitationActivationService);
    service.captureFromLocation();
    expect(location.pathname).toBe('/auth/activate');
    expect(location.hash).toBe('');
    expect(service.takeCapturedToken()).toBe(token);
    expect(service.takeCapturedToken()).toBeNull();
  });

  it('does not accept query credentials or malformed fragments', () => {
    const service = TestBed.inject(InvitationActivationService);
    history.replaceState(null, '', '/auth/activate?token=' + token);
    service.captureFromLocation();
    expect(location.search).toBe('');
    expect(service.takeCapturedToken()).toBeNull();
    history.replaceState(null, '', '/auth/activate#token=invalid');
    service.captureFromLocation();
    expect(location.hash).toBe('');
    expect(service.takeCapturedToken()).toBeNull();
  });

  it('resolves the browser host without using cached tenant scope', () => {
    TestBed.inject(TenantContextService).resolveCurrentHost().subscribe();
    const req = TestBed.inject(HttpTestingController).expectOne('/api/system/tenants/resolve');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('X-Tenant-Domain')).toBe(location.hostname.toLowerCase());
    req.flush({ id: 'fixture', slug: 'fixture', name: 'Fixture' });
  });

  it('posts the exact backend request to the same-origin public endpoint', () => {
    const request = { tenantSlug: 'fixture', token, password: 'Example-Password1!' };
    TestBed.inject(InvitationActivationService).activate(request).subscribe(result => expect(result.activated).toBe(true));
    const req = TestBed.inject(HttpTestingController).expectOne('/api/public/tenant-invitations/activate');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    expect(req.request.urlWithParams).not.toContain(token);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ activated: true });
  });
});
