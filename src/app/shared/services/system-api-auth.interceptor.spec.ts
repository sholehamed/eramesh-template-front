import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TokenStorageService } from './token-storage.service';
import { systemApiAuthInterceptor } from './system-api-auth.interceptor';

describe('legacy System API auth boundary', () => {
  let http: HttpClient;
  let testing: HttpTestingController;
  let accountType: string;
  beforeEach(() => {
    accountType = 'system';
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([systemApiAuthInterceptor])), provideHttpClientTesting(),
      { provide: TokenStorageService, useValue: { getAccountType: () => accountType, getAccessToken: () => 'fixture-token' } },
    ] });
    http = TestBed.inject(HttpClient);
    testing = TestBed.inject(HttpTestingController);
  });
  afterEach(() => testing.verify());

  it('sends the existing System bearer only to the same-origin System API', () => {
    http.get('/api/system/Admins/pagedList').subscribe();
    const req = testing.expectOne('/api/system/Admins/pagedList');
    expect(req.request.headers.get('Authorization')).toBe('Bearer fixture-token');
    req.flush({});
    for (const url of ['/api/system/Auth/interactive-login', '/api/system/Auth/system-first-login/resolve',
      '/api/system/Captcha', '/api/tenant/workspace', '/bff/session', 'https://other.invalid/api/system/Admins/']) {
      http.get(url).subscribe();
      const request = testing.expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
    }
  });

  it('does not send a tenant bearer to System', () => {
    accountType = 'tenant';
    http.get('/api/system/Admins/').subscribe();
    const request = testing.expectOne('/api/system/Admins/');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });
});
