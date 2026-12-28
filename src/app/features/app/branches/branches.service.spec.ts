import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { BranchesService, BranchWrite } from './branches.service';

describe('BranchesService', () => {
  let service: BranchesService, http: HttpTestingController;
  let allowed: boolean, afterRefresh: boolean, csrfCalls: number;
  const session = { user: { id: 'actor' }, context: { tenantId: 'tenant' } };
  const base = environment.apiUrl + '/tenant/workspace/branches';
  const id = 'c0d0e0f0-1234-4321-aaaa-123456789abc';
  const version = 'AQAAAAAAAAA=';
  const body: BranchWrite = { name: ' North ', city: ' City ', address: ' Address ', phone: ' ' };
  beforeEach(() => {
    allowed = afterRefresh = true;
    session.context.tenantId = 'tenant';
    csrfCalls = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: { session: () => session, allows: () => allowed, load: () => { allowed = afterRefresh; return of(undefined); } } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrfCalls++; return of(undefined); } } },
    ] });
    service = TestBed.inject(BranchesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('lists exact branch members and sends only assignment and reviewed version', () => {
    const userId = 'c0d0e0f0-1234-4321-aaaa-123456789abd';
    service.memberPage(id, 1).subscribe(page => service.changeMember(page, userId, true).subscribe(result =>
      expect(result.version).toBe('AgAAAAAAAAA=')));
    http.expectOne(r => r.method === 'GET' && r.url === base + '/' + id + '/members').flush({
      branchId: id, branchName: 'North', version, page: 1, totalCount: 1, hasNext: false,
      items: [{ id: userId, userName: 'staff', isActive: false, assigned: false }],
    });
    const mutation = http.expectOne({ method: 'PUT', url: base + '/' + id + '/members/' + userId });
    expect(mutation.request.body).toEqual({ assigned: true, expectedVersion: version });
    expect(csrfCalls).toBe(1);
    mutation.flush({ version: 'AgAAAAAAAAA=' });
  });
  it('blocks membership change if workspace permission is revoked during refresh', () => {
    const userId = 'c0d0e0f0-1234-4321-aaaa-123456789abd';
    let status = 0;
    afterRefresh = false;
    service.changeMember({ branchId: id, branchName: 'North', version, page: 1, totalCount: 1, hasNext: false,
      actorId: 'actor', tenantId: 'tenant', items: [{ id: userId, userName: 'staff', isActive: true, assigned: false }],
    }, userId, true).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    expect(csrfCalls).toBe(0);
    http.expectNone(base + '/' + id + '/members/' + userId);
  });
  it('previews both branches and sends only identifiers and versions after live permission and CSRF', () => {
    const mainId = 'c0d0e0f0-1234-4321-aaaa-123456789abd';
    const currentMain = { id: mainId, name: 'Main', version };
    const target = { id, name: 'North', version };
    service.previewMain(id).subscribe(preview => {
      service.changeMain(id, preview).subscribe(result => expect(result.id).toBe(id));
    });
    http.expectOne({ method: 'GET', url: base + '/' + id + '/main-change' }).flush({ currentMain, target });
    const mutation = http.expectOne({ method: 'PUT', url: base + '/' + id + '/main-change' });
    expect(mutation.request.body).toEqual({ expectedMainId: mainId, expectedMainVersion: version, expectedTargetVersion: version });
    expect(csrfCalls).toBe(1);
    mutation.flush({ ...target, version: 'AgAAAAAAAAA=' });
  });
  it('blocks a stale session or revoked permission before changing the main branch', () => {
    const preview = { currentMain: { id: 'c0d0e0f0-1234-4321-aaaa-123456789abd', name: 'Main', version },
      target: { id, name: 'North', version }, actorId: 'actor', tenantId: 'tenant' };
    let status = 0;
    session.context.tenantId = 'other';
    service.changeMain(id, preview).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    session.context.tenantId = 'tenant';
    afterRefresh = false;
    service.changeMain(id, preview).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    expect(csrfCalls).toBe(0);
    http.expectNone(base + '/' + id + '/main-change');
  });
  it('uses bounded server page/search, including clamped pages, without requiring manage rights', () => {
    allowed = false;
    service.page(2, 25, '  100% تهران  ').subscribe(page => {
      expect(page.page).toBe(1);
      expect(page.totalCount).toBe(1);
      expect(page.items[0].id).toBe(id);
    });
    const request = http.expectOne(r => r.method === 'GET' && r.url === base + '/paged');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('pageSize')).toBe('25');
    expect(request.request.params.get('search')).toBe('100% تهران');
    expect(csrfCalls).toBe(0);
    request.flush({ items: [{ ...body, id, isMain: true }], page: 1, totalCount: 1, hasNext: false });
  });
  it('discards a late response from a previous tenant', () => {
    let status = 0;
    service.page(1, 10, '').subscribe({ error: err => status = err.status });
    const request = http.expectOne(r => r.url === base + '/paged');
    session.context.tenantId = 'new-tenant';
    request.flush({ items: [], page: 1, totalCount: 0, hasNext: false });
    expect(status).toBe(403);
  });
  it('rejects invalid pagination and malformed page responses', () => {
    let status = 0;
    service.page(0, 10, '').subscribe({ error: err => status = err.status });
    expect(status).toBe(400);
    service.page(1, 100, '').subscribe({ error: err => status = err.status });
    expect(status).toBe(400);
    service.page(1, 10, 'x'.repeat(121)).subscribe({ error: err => status = err.status });
    expect(status).toBe(400);
    http.expectNone(r => r.url === base + '/paged');
    service.page(1, 10, '').subscribe({ error: err => status = err.status });
    http.expectOne(r => r.url === base + '/paged').flush({ items: [], page: 2, totalCount: 0, hasNext: false });
    expect(status).toBe(502);
  });
  it('uses the existing same-origin list and write contracts, only editable fields after CSRF', () => {
    service.list().subscribe();
    http.expectOne(base).flush([]);
    service.save({ ...body, tenantId: 'foreign', isMain: true } as BranchWrite).subscribe();
    const create = http.expectOne(base);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ name: 'North', city: 'City', address: 'Address', phone: null });
    expect(create.request.headers.has('Authorization')).toBe(false);
    expect(csrfCalls).toBe(1);
    create.flush({ id });
    service.save(body, id, version).subscribe();
    const edit = http.expectOne(base + '/' + id);
    expect(edit.request.method).toBe('PUT');
    expect(edit.request.body).toEqual({ name: 'North', city: 'City', address: 'Address', phone: null, expectedVersion: version });
    edit.flush({ id });
  });
  it('loads exact branch details and rejects mismatched or unversioned responses', () => {
    service.detail(id).subscribe(row => expect(row.version).toBe(version));
    http.expectOne({ method: 'GET', url: base + '/' + id }).flush({ ...body, id, version });
    let status = 0;
    service.detail(id).subscribe({ error: err => status = err.status });
    http.expectOne(base + '/' + id).flush({ ...body, id: 'foreign', version });
    expect(status).toBe(502);
    service.detail(id).subscribe({ error: err => status = err.status });
    http.expectOne(base + '/' + id).flush({ ...body, id });
    expect(status).toBe(502);
    service.save(body, id).subscribe({ error: err => status = err.status });
    expect(status).toBe(400);
    http.expectNone(base + '/' + id);
  });
  it('fails closed on missing or revoked permission and invalid identifier', () => {
    let status = 0;
    allowed = false;
    service.save(body).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    allowed = true;
    afterRefresh = false;
    service.save(body).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    service.save(body, '../foreign').subscribe({ error: err => status = err.status });
    expect(status).toBe(400);
    expect(csrfCalls).toBe(0);
    http.expectNone(base);
  });
});
