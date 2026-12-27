import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { MembersService, MemberWrite } from './members.service';

describe('MembersService', () => {
  const base = environment.apiUrl + '/tenant/workspace';
  const id = 'c0d0e0f0-1234-4321-aaaa-123456789abc';
  const actor = 'a0b0c0d0-1234-4321-aaaa-123456789abc';
  const caps = { canViewMembers: true, canCreateMembers: true, canInviteMembers: true, canIssueTemporaryPassword: true };
  const body: MemberWrite = { userName: ' staff ', firstName: ' A ', lastName: ' B ', email: ' ' };
  let service: MembersService, http: HttpTestingController, csrf: number, allowed: boolean, afterRefresh: boolean;
  beforeEach(() => {
    csrf = 0;
    allowed = afterRefresh = true;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: { session: () => ({ user: { id: actor }, context: { tenantId: 'tenant' } }),
        allows: () => allowed, load: () => { allowed = afterRefresh; return of(undefined); } } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrf++; return of(undefined); } } },
    ] });
    service = TestBed.inject(MembersService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses server paging and whitelists member creation after live capability and CSRF', () => {
    service.list(2).subscribe();
    const list = http.expectOne(base + '/members?page=2');
    expect(list.request.method).toBe('GET');
    list.flush({ items: [], page: 2, hasNext: false, totalCount: 0 });
    service.create({ ...body, tenantId: 'foreign', isActive: true } as MemberWrite).subscribe();
    http.expectNone(base + '/members');
    http.expectOne(base + '/admin-capabilities').flush(caps);
    const create = http.expectOne(base + '/members');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ userName: 'staff', firstName: 'A', lastName: 'B', email: null });
    expect(create.request.headers.has('Authorization')).toBe(false);
    expect(csrf).toBe(1);
    create.flush({ id, isActive: false });
  });
  it('checks invite and initial password capability separately, using exact target routes', () => {
    service.invite(id).subscribe();
    http.expectOne(base + '/admin-capabilities').flush(caps);
    http.expectOne(base + '/members/' + id + '/invitations').flush({ status: 'submitted' });
    service.issue(id).subscribe();
    http.expectOne(base + '/admin-capabilities').flush(caps);
    http.expectOne(base + '/members/' + id + '/temporary-password').flush({ expiresAtUtc: '2030-01-01' });
    expect(csrf).toBe(2);
  });
  it('denies revoked permission, self, malformed target or missing live capability before mutation', () => {
    let status = 0;
    service.issue(actor).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    service.invite('../other').subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    service.create(body).subscribe({ error: e => status = e.status });
    http.expectOne(base + '/admin-capabilities').flush({ ...caps, canCreateMembers: false });
    expect(status).toBe(403);
    afterRefresh = false;
    service.create(body).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    http.expectNone(base + '/members');
    expect(csrf).toBe(0);
  });
});
