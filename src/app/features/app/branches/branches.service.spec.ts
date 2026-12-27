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
  const body: BranchWrite = { name: ' North ', city: ' City ', address: ' Address ', phone: ' ' };
  beforeEach(() => {
    allowed = afterRefresh = true;
    csrfCalls = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: { session: () => session, allows: () => allowed, load: () => { allowed = afterRefresh; return of(undefined); } } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrfCalls++; return of(undefined); } } },
    ] });
    service = TestBed.inject(BranchesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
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
    service.save(body, id).subscribe();
    const edit = http.expectOne(base + '/' + id);
    expect(edit.request.method).toBe('PUT');
    edit.flush({ id });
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
