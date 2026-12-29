import { Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TokenStorageService } from './token-storage.service';
import { systemApiAuthInterceptor } from './system-api-auth.interceptor';

describe('legacy System API auth boundary', () => {
  let http: HttpClient;
  let testing: HttpTestingController;
  let accountType: string;
  let token: string | null;
  let redirects: string[];
  beforeEach(() => {
    accountType = 'system';
    token = 'fixture-token';
    redirects = [];
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([systemApiAuthInterceptor])), provideHttpClientTesting(),
      { provide: TokenStorageService, useValue: { getAccountType: () => accountType, getAccessToken: () => token, clear: () => { token = null; } } },
      { provide: Router, useValue: { navigateByUrl: (url: string) => { redirects.push(url); return Promise.resolve(true); } } },
    ] });
    http = TestBed.inject(HttpClient);
    testing = TestBed.inject(HttpTestingController);
  });
  it('authenticates only the local System userinfo read within Auth', () => {
    const url = '/api/system/Auth/userinfo';
    http.get(url).subscribe();
    const read = testing.expectOne(url);
    expect(read.request.headers.get('Authorization')).toBe('Bearer fixture-token');
    read.flush({});
    http.post(url, {}).subscribe();
    const write = testing.expectOne(url);
    expect(write.request.headers.has('Authorization')).toBe(false);
    write.flush({});
    for (const target of [url + '/other', 'https://other.invalid' + url]) {
      http.get(target).subscribe();
      const request = testing.expectOne(target);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush({});
    }
    accountType = 'tenant';
    http.get(url).subscribe();
    const tenant = testing.expectOne(url);
    expect(tenant.request.headers.has('Authorization')).toBe(false);
    tenant.flush({});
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

  it('clears only the rejected current System token on 401 and never retries a write', () => {
    http.post('/api/system/Admins/update', {}).subscribe({ error: () => {} });
    testing.expectOne('/api/system/Admins/update').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(token).toBeNull();
    expect(redirects).toEqual(['/system/auth/login']);
    testing.expectNone('/api/system/Admins/update');
  });

  it('preserves new sessions after a delayed 401 and current sessions on 403', () => {
    http.get('/api/system/Admins/').subscribe({ error: () => {} });
    const earlier = testing.expectOne('/api/system/Admins/');
    token = 'new-token';
    earlier.flush({}, { status: 401, statusText: 'Unauthorized' });
    http.get('/api/system/Admins/').subscribe({ error: () => {} });
    testing.expectOne('/api/system/Admins/').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(token).toBe('new-token');
    expect(redirects).toEqual([]);
  });

  it('does not clear System storage on a tenant/BFF 401', () => {
    http.get('/bff/session').subscribe({ error: () => {} });
    testing.expectOne('/bff/session').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(token).toBe('fixture-token');
    expect(redirects).toEqual([]);
  });

  it('does not send a tenant bearer to System', () => {
    accountType = 'tenant';
    http.get('/api/system/Admins/').subscribe();
    const request = testing.expectOne('/api/system/Admins/');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });
});
