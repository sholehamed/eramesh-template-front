import { FormGroup, FormControl } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminsService } from './admins.service';

describe('System admin API contract', () => {
  let service: AdminsService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AdminsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the dedicated System admin list and allowlisted create contract', () => {
    const query = { pageNumber: 1, pageSize: 10, filters: [] };
    service.pagedList(query).subscribe();
    const list = http.expectOne('/api/system/Admins/pagedList');
    expect(list.request.body).toEqual(query);
    list.flush({ pageNumber: 1, totalPages: 0, totalCount: 0, data: [] });
    const form = new FormGroup({
      userName: new FormControl('fixture'), firstName: new FormControl('First'), lastName: new FormControl('Last'),
      email: new FormControl('fixture@example.test'), isActive: new FormControl(true), password: new FormControl('ignored'),
    });
    service.create(form).subscribe();
    const create = http.expectOne('/api/system/Admins/');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ userName: 'fixture', firstName: 'First', lastName: 'Last', email: 'fixture@example.test' });
    create.flush({ id: 'fixture', isActive: false });
  });

  it('issues only via the distinct initial credential route', () => {
    service.issueInitialPassword('fixture').subscribe();
    const issue = http.expectOne('/api/system/Admins/fixture/temporary-password');
    expect(issue.request.method).toBe('POST');
    expect(issue.request.body).toEqual({});
    issue.flush({ temporaryPassword: 'fixture', expiresAtUtc: new Date().toISOString() });
  });
  it('uses the dedicated versioned lifecycle endpoints and exact allowed fields', () => {
    service.lifecycle('fixture').subscribe();
    const read = http.expectOne('/api/system/Admins/fixture/lifecycle');
    expect(read.request.method).toBe('GET');
    read.flush({ id: 'fixture', version: 'v1' });
    service.updateProfile('fixture', { firstName: 'First', lastName: 'Last', email: 'fixture@example.test', expectedVersion: 'v1' }).subscribe();
    const profile = http.expectOne('/api/system/Admins/fixture/profile');
    expect(profile.request.method).toBe('PUT');
    expect(profile.request.body).toEqual({ firstName: 'First', lastName: 'Last', email: 'fixture@example.test', expectedVersion: 'v1' });
    profile.flush({ id: 'fixture', version: 'v2' });
    service.setState('fixture', false, 'v2').subscribe();
    const state = http.expectOne('/api/system/Admins/fixture/state');
    expect(state.request.method).toBe('PUT');
    expect(state.request.body).toEqual({ isActive: false, expectedVersion: 'v2' });
    state.flush({ id: 'fixture', version: 'v3' });
    service.setLock('fixture', true, 'v3').subscribe();
    const lock = http.expectOne('/api/system/Admins/fixture/lock');
    expect(lock.request.method).toBe('PUT');
    expect(lock.request.body).toEqual({ isLockedOut: true, expectedVersion: 'v3' });
    lock.flush({ id: 'fixture', version: 'v4' });
  });
  it('uses the bounded direct grant list and exact single-pair mutation routes', () => {
    service.grantPage('fixture', 'roles', { pageNumber: 2, pageSize: 10,
      filters: [{ filterBy: '__global', value: 'operator', operatorType: 'contains' }] }).subscribe();
    const page = http.expectOne(req => req.url === '/api/system/Admins/fixture/roles');
    expect(page.request.method).toBe('GET');
    expect(page.request.params.get('pageNumber')).toBe('2');
    expect(page.request.params.get('search')).toBe('operator');
    page.flush({ data: [], pageNumber: 2, totalCount: 0, totalPages: 0 });
    service.setRole('fixture', 'role', true).subscribe();
    const assign = http.expectOne('/api/system/Admins/fixture/roles/role');
    expect(assign.request.method).toBe('PUT'); assign.flush(null);
    service.setRole('fixture', 'role', false).subscribe();
    const revoke = http.expectOne('/api/system/Admins/fixture/roles/role');
    expect(revoke.request.method).toBe('DELETE'); revoke.flush(null);
    for (const granted of [true, false, null]) {
      service.setPermission('fixture', 'permission', granted).subscribe();
      const request = http.expectOne('/api/system/Admins/fixture/permissions/permission' + (granted === null ? '' : granted ? '/allow' : '/deny'));
      expect(request.request.method).toBe(granted === null ? 'DELETE' : 'PUT');
      request.flush(null);
    }
  });
  it('reads the dedicated bounded grant audit without sending write or tenant fields', () => {
    service.grantAudit({ pageNumber: 2, pageSize: 10,
      filters: [{ filterBy: '__global', value: 'UserRole', operatorType: 'contains' }] }).subscribe();
    const page = http.expectOne(req => req.url === '/api/system/Admins/grant-audit');
    expect(page.request.method).toBe('GET');
    expect(page.request.params.get('pageNumber')).toBe('2');
    expect(page.request.params.get('pageSize')).toBe('10');
    expect(page.request.params.get('search')).toBe('UserRole');
    expect(page.request.body).toBeNull();
    page.flush({ data: [], pageNumber: 2, totalCount: 0, totalPages: 0 });
  });
  it('uses the separate read-only lifecycle and denial audit endpoints', () => {
    const query = { pageNumber: 1, pageSize: 10, filters: [] };
    service.lifecycleAudit(query).subscribe();
    const lifecycle = http.expectOne(req => req.url === '/api/system/Admins/lifecycle-audit');
    expect(lifecycle.request.method).toBe('GET');
    expect(lifecycle.request.body).toBeNull();
    lifecycle.flush({ data: [], pageNumber: 1, totalCount: 0, totalPages: 0 });
    service.denialAudit(query).subscribe();
    const denial = http.expectOne(req => req.url === '/api/system/Admins/denial-audit');
    expect(denial.request.method).toBe('GET');
    expect(denial.request.params.get('pageSize')).toBe('10');
    denial.flush({ data: [], pageNumber: 1, totalCount: 0, totalPages: 0 });
  });
});
