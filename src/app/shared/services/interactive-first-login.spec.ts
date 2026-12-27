import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { TenantContextService } from './tenant-context.service';
import { TokenStorageService } from './token-storage.service';
import { environment } from '../../../environments/environment';

describe('interactive first-login transport', () => {
  let http: HttpTestingController;
  let auth: AuthService;
  const base = environment.apiUrl + '/system/Auth';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantContextService, useValue: {} },
      { provide: TokenStorageService, useValue: {} },
    ] });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses fresh identity CSRF then the exact restricted endpoint, without bearer or storage writes', () => {
    const input = { tenantSlug: 'fixture', challenge: 'A'.repeat(64), newPassword: 'Fixture-Password-123' };
    auth.completeInteractiveFirstLogin(input).subscribe(result => {
      expect(result).toEqual({ passwordChanged: true, requiresRelogin: true });
    });
    const csrf = http.expectOne(base + '/csrf');
    expect(csrf.request.method).toBe('GET');
    http.expectNone(base + '/interactive-first-login/complete');
    csrf.flush(null, { status: 204, statusText: 'No Content' });
    const request = http.expectOne(base + '/interactive-first-login/complete');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(input);
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.params.keys()).toEqual([]);
    request.flush({ passwordChanged: true, requiresRelogin: true });
    http.expectNone(base + '/login');
  });
});
